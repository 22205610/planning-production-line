-- =============================================================================
-- LinePlan — initial database schema
-- Planning of Production Lines (Capstone, Cyprus International University)
--
-- How to run: Supabase Dashboard → SQL Editor → New query → paste this file → Run.
-- The script is wrapped in one transaction: it either applies completely or not at all.
--
-- Security model
--   * Every table has Row Level Security (RLS) ON.
--   * A signed-in user can only read and change rows where user_id = their own id.
--   * Anonymous visitors (the "anon" role) get no table access at all.
--   * Child rows (BOM lines, plans, orders, ...) use composite foreign keys
--     (user_id, parent_id) so a row can never point at another user's data.
--
-- Units (see PLAN.md, section 3)
--   * Quantities: whole units.   * Times: minutes.   * Planning bucket: 1 week.
--   * holding_cost_year: per unit per year.   * Money: numeric (exact decimals).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles and settings (one row each per user, created automatically on sign-up)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 80),
  company     text check (char_length(company) <= 100),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.settings (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  currency                text    not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  weeks_per_year          integer not null default 52    check (weeks_per_year between 48 and 53),
  working_days_per_week   integer not null default 5     check (working_days_per_week between 1 and 7),
  holding_cost_basis      text    not null default 'ending'  check (holding_cost_basis in ('ending', 'average')),
  eoq_rounding            text    not null default 'up'      check (eoq_rounding in ('up', 'nearest')),
  eoq_use_multiples       boolean not null default true,
  default_service_level   numeric(5,4) not null default 0.95 check (default_service_level > 0.5 and default_service_level < 1),
  forecast_holdout_share  numeric(4,3) not null default 0.25 check (forecast_holdout_share >= 0.1 and forecast_holdout_share <= 0.5),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- Creates the profile and settings rows when someone registers.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, company)
  values (
    new.id,
    left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 80),
    left(nullif(trim(new.raw_user_meta_data ->> 'company'), ''), 100)
  );
  insert into public.settings (user_id) values (new.id);
  return new;
end;
$$;

-- Only the trigger may run this function; it must not be callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Master data
-- -----------------------------------------------------------------------------

create table public.products (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code                 text not null check (char_length(code) between 1 and 40),
  name                 text not null check (char_length(name) between 1 and 120),
  type                 text not null default 'finished' check (type in ('finished', 'component', 'raw')),
  unit                 text not null default 'pcs' check (char_length(unit) between 1 and 12),
  unit_cost            numeric(14,4) not null default 0 check (unit_cost >= 0),
  setup_cost           numeric(14,4) not null default 0 check (setup_cost >= 0),
  holding_cost_year    numeric(14,4) not null default 0 check (holding_cost_year >= 0),
  lead_time_weeks      integer not null default 0 check (lead_time_weeks between 0 and 104),
  safety_stock         integer not null default 0 check (safety_stock >= 0),
  opening_stock        integer not null default 0 check (opening_stock >= 0),
  weekly_capacity      integer check (weekly_capacity > 0),
  expected_scrap_rate  numeric(5,4) not null default 0 check (expected_scrap_rate >= 0 and expected_scrap_rate < 0.5),
  notes                text check (char_length(notes) <= 2000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (user_id, code),
  unique (user_id, id)
);
comment on column public.products.opening_stock is
  'Stock on hand when the product was set up. System on-hand = opening_stock + receipts − issues ± adjustments.';
comment on column public.products.weekly_capacity is
  'Maximum units that can be produced per week (null = no limit). Used for capacity flags in lot sizing.';

create table public.bom_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid(),
  parent_id     uuid not null,
  component_id  uuid not null,
  qty_per_unit  numeric(14,4) not null check (qty_per_unit > 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (parent_id <> component_id),
  unique (parent_id, component_id),
  foreign key (user_id, parent_id)    references public.products (user_id, id) on delete cascade,
  foreign key (user_id, component_id) references public.products (user_id, id) on delete cascade
);

-- Rejects a BOM line that would make a product (indirectly) a component of itself.
create or replace function public.bom_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    with recursive descendants (product_id) as (
      select b.component_id
        from public.bom_items b
       where b.parent_id = new.component_id
         and b.id <> new.id
      union
      select b.component_id
        from public.bom_items b
        join descendants d on b.parent_id = d.product_id
       where b.id <> new.id
    )
    select 1 from descendants where product_id = new.parent_id
  ) then
    raise exception 'This BOM line would create a cycle: the parent product is already used inside this component.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bom_items_prevent_cycle before insert or update of parent_id, component_id on public.bom_items
  for each row execute function public.bom_prevent_cycle();

create table public.work_stations (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                   text not null check (char_length(name) between 1 and 80),
  stations_available     integer not null default 1 check (stations_available between 1 and 1000),
  shift_min              integer not null check (shift_min > 0 and shift_min <= 1440),
  breaks_min             integer not null default 0 check (breaks_min >= 0),
  maintenance_min        integer not null default 0 check (maintenance_min >= 0),
  working_days_per_week  integer not null default 5 check (working_days_per_week between 1 and 7),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  -- Available time = shift − breaks − maintenance must stay positive.
  check (breaks_min + maintenance_min < shift_min),
  unique (user_id, name),
  unique (user_id, id)
);

create table public.routings (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null default auth.uid(),
  product_id               uuid not null,
  work_station_id          uuid not null,
  sequence                 integer not null default 10 check (sequence > 0),
  setup_time_min           numeric(10,2) not null default 0 check (setup_time_min >= 0),
  standard_cycle_time_min  numeric(10,4) not null check (standard_cycle_time_min > 0),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (product_id, work_station_id),
  foreign key (user_id, product_id)      references public.products (user_id, id) on delete cascade,
  foreign key (user_id, work_station_id) references public.work_stations (user_id, id) on delete cascade
);

create table public.demand_history (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid(),
  product_id    uuid not null,
  period_start  date not null check (extract(isodow from period_start) = 1),  -- weeks start on Monday
  quantity      integer not null check (quantity >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (product_id, period_start),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- Planning results (saved runs)
-- -----------------------------------------------------------------------------

create table public.forecasts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  product_id  uuid not null,
  method      text not null check (method in ('WMA', 'SES', 'HOLT', 'HOLT_WINTERS')),
  params      jsonb not null default '{}'::jsonb,
  horizon     integer not null check (horizon between 1 and 104),
  first_period date not null check (extract(isodow from first_period) = 1),
  forecast_values jsonb not null,
  mad         numeric(14,4) check (mad >= 0),
  mape        numeric(9,4)  check (mape >= 0),
  created_at  timestamptz not null default now(),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

create table public.plan_runs (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid(),
  product_id             uuid not null,
  method                 text not null check (method in ('L4L', 'EOQ', 'FPR', 'SM', 'WW')),
  params                 jsonb not null default '{}'::jsonb,
  first_period           date not null check (extract(isodow from first_period) = 1),
  horizon                integer not null check (horizon between 1 and 104),
  setup_cost_total       numeric(16,2) not null check (setup_cost_total >= 0),
  holding_cost_total     numeric(16,2) not null check (holding_cost_total >= 0),
  production_cost_total  numeric(16,2) not null check (production_cost_total >= 0),
  total_cost             numeric(16,2) not null check (total_cost >= 0),
  created_at             timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

create table public.plan_periods (
  plan_run_id         uuid not null,
  user_id             uuid not null default auth.uid(),
  period              integer not null check (period >= 1),
  gross_req           integer not null check (gross_req >= 0),
  scheduled_receipts  integer not null default 0 check (scheduled_receipts >= 0),
  projected_on_hand   integer not null,
  net_req             integer not null check (net_req >= 0),
  planned_receipt     integer not null check (planned_receipt >= 0),
  planned_release     integer not null check (planned_release >= 0),
  over_capacity       boolean not null default false,
  primary key (plan_run_id, period),
  foreign key (user_id, plan_run_id) references public.plan_runs (user_id, id) on delete cascade
);

create table public.mrp_runs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid(),
  root_product_id  uuid not null,
  plan_run_id      uuid,
  first_period     date not null check (extract(isodow from first_period) = 1),
  horizon          integer not null check (horizon between 1 and 104),
  created_at       timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, root_product_id) references public.products (user_id, id) on delete cascade,
  foreign key (user_id, plan_run_id)     references public.plan_runs (user_id, id) on delete cascade
);

create table public.mrp_lines (
  mrp_run_id          uuid not null,
  user_id             uuid not null default auth.uid(),
  product_id          uuid not null,
  bom_level           integer not null check (bom_level >= 0),
  period              integer not null check (period >= 1),
  gross_req           integer not null check (gross_req >= 0),
  scheduled_receipts  integer not null default 0 check (scheduled_receipts >= 0),
  projected_on_hand   integer not null,
  net_req             integer not null check (net_req >= 0),
  planned_receipt     integer not null check (planned_receipt >= 0),
  planned_release     integer not null check (planned_release >= 0),
  primary key (mrp_run_id, product_id, period),
  foreign key (user_id, mrp_run_id) references public.mrp_runs (user_id, id) on delete cascade,
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- Shop floor
-- -----------------------------------------------------------------------------

create table public.production_orders (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid(),
  order_no             text not null check (char_length(order_no) between 1 and 40),
  product_id           uuid not null,
  work_station_id      uuid,
  units_required       integer not null check (units_required > 0),
  expected_scrap_rate  numeric(5,4) not null default 0 check (expected_scrap_rate >= 0 and expected_scrap_rate < 0.5),
  -- Units to start = ⌈units required ÷ (1 − expected scrap rate)⌉, computed with exact decimals.
  units_to_start       integer generated always as (ceil(units_required::numeric / (1 - expected_scrap_rate))::integer) stored,
  start_date           date,
  queue_time_min       integer not null default 0 check (queue_time_min >= 0),
  status               text not null default 'planned'
                       check (status in ('planned', 'released', 'in_progress', 'completed', 'cancelled')),
  planned_finish       timestamptz,
  notes                text check (char_length(notes) <= 2000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (user_id, order_no),
  unique (user_id, id),
  foreign key (user_id, product_id)      references public.products (user_id, id) on delete restrict,
  foreign key (user_id, work_station_id) references public.work_stations (user_id, id) on delete restrict
);

-- Batch counts follow these definitions (PLAN.md 4.5–4.6):
--   produced  = units that came out of the process and were inspected (≤ started)
--   defective = units that failed first inspection (≤ produced)
--   second_pass = defective units reworked and passed; scrapped = defective units thrown away
--   conforming = produced − defective + second_pass
create table public.batches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid(),
  order_id         uuid not null,
  work_station_id  uuid,
  started_at       timestamptz not null,
  finished_at      timestamptz,
  setup_time_min   numeric(10,2) not null default 0 check (setup_time_min >= 0),
  units_started    integer not null check (units_started >= 0),
  units_produced   integer not null default 0 check (units_produced >= 0),
  defective        integer not null default 0 check (defective >= 0),
  second_pass      integer not null default 0 check (second_pass >= 0),
  scrapped         integer not null default 0 check (scrapped >= 0),
  notes            text check (char_length(notes) <= 2000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (finished_at is null or finished_at > started_at),
  check (units_produced <= units_started),
  check (defective <= units_produced),
  check (second_pass + scrapped <= defective),
  foreign key (user_id, order_id)        references public.production_orders (user_id, id) on delete cascade,
  foreign key (user_id, work_station_id) references public.work_stations (user_id, id) on delete restrict
);

create table public.inventory_transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid(),
  product_id   uuid not null,
  occurred_on  date not null default current_date,
  type         text not null check (type in ('receipt', 'issue', 'adjustment')),
  -- receipts and issues are positive amounts; adjustments carry their own sign
  quantity     integer not null,
  reference    text check (char_length(reference) <= 80),
  note         text check (char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  check ((type in ('receipt', 'issue') and quantity > 0) or (type = 'adjustment' and quantity <> 0)),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade
);

create table public.reservations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid(),
  product_id  uuid not null,
  order_id    uuid,
  quantity    integer not null check (quantity > 0),
  released    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (user_id, product_id) references public.products (user_id, id) on delete cascade,
  foreign key (user_id, order_id)   references public.production_orders (user_id, id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------

create trigger products_updated_at          before update on public.products          for each row execute function public.set_updated_at();
create trigger bom_items_updated_at         before update on public.bom_items         for each row execute function public.set_updated_at();
create trigger work_stations_updated_at     before update on public.work_stations     for each row execute function public.set_updated_at();
create trigger routings_updated_at          before update on public.routings          for each row execute function public.set_updated_at();
create trigger demand_history_updated_at    before update on public.demand_history    for each row execute function public.set_updated_at();
create trigger production_orders_updated_at before update on public.production_orders for each row execute function public.set_updated_at();
create trigger batches_updated_at           before update on public.batches           for each row execute function public.set_updated_at();
create trigger reservations_updated_at      before update on public.reservations      for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Indexes for foreign keys and common lookups
-- -----------------------------------------------------------------------------

create index bom_items_component_idx          on public.bom_items (user_id, component_id);
create index routings_work_station_idx        on public.routings (user_id, work_station_id);
create index demand_history_product_idx       on public.demand_history (user_id, product_id, period_start);
create index forecasts_product_idx            on public.forecasts (user_id, product_id, created_at desc);
create index plan_runs_product_idx            on public.plan_runs (user_id, product_id, created_at desc);
create index plan_periods_user_idx            on public.plan_periods (user_id, plan_run_id);
create index mrp_runs_product_idx             on public.mrp_runs (user_id, root_product_id);
create index mrp_runs_plan_idx                on public.mrp_runs (user_id, plan_run_id);
create index mrp_lines_user_idx               on public.mrp_lines (user_id, mrp_run_id);
create index mrp_lines_product_idx            on public.mrp_lines (user_id, product_id);
create index production_orders_product_idx    on public.production_orders (user_id, product_id);
create index production_orders_station_idx    on public.production_orders (user_id, work_station_id);
create index batches_order_idx                on public.batches (user_id, order_id);
create index batches_station_idx              on public.batches (user_id, work_station_id);
create index inventory_tx_product_idx         on public.inventory_transactions (user_id, product_id, occurred_on);
create index reservations_product_idx         on public.reservations (user_id, product_id);
create index reservations_order_idx           on public.reservations (user_id, order_id);

-- -----------------------------------------------------------------------------
-- Row Level Security and API access
-- -----------------------------------------------------------------------------

-- Profiles and settings: keyed by the user's own id. Rows are created by the sign-up trigger.
alter table public.profiles enable row level security;
alter table public.settings enable row level security;

create policy "Users read their own profile"   on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users update their own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Users read their own settings"   on public.settings for select to authenticated using (user_id = (select auth.uid()));
create policy "Users update their own settings" on public.settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, update on public.profiles to authenticated;
grant select, update on public.settings to authenticated;

-- All other tables: the same four owner-only policies.
do $$
declare
  t text;
begin
  foreach t in array array[
    'products', 'bom_items', 'work_stations', 'routings', 'demand_history',
    'forecasts', 'plan_runs', 'plan_periods', 'mrp_runs', 'mrp_lines',
    'production_orders', 'batches', 'inventory_transactions', 'reservations'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Owners read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "Owners insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "Owners update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "Owners delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

commit;
