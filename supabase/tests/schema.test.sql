-- Security and constraint tests for the LinePlan schema. See README.md in this folder.
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
insert into auth.users (id, raw_user_meta_data) values
  (:'A', '{"full_name":"  Ayse Demir ","company":"Demir Furniture"}'),
  (:'B', '{}');

-- T1: sign-up trigger created profile + settings
do $$ begin
  assert (select full_name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Ayse Demir', 'T1 profile name trimmed';
  assert (select count(*) from public.settings) = 2, 'T1 settings rows';
  assert (select company from public.profiles where id = '22222222-2222-2222-2222-222222222222') is null, 'T1 empty company is null';
  raise notice 'T1 sign-up trigger: PASS';
end $$;

-- Act as user A
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.products (code, name, type, unit_cost, setup_cost, holding_cost_year) values
  ('CH-200', 'Office Chair', 'finished', 40, 180, 78),
  ('SEAT', 'Seat', 'component', 10, 50, 10),
  ('LEG', 'Leg', 'component', 2, 20, 2);
insert into public.bom_items (parent_id, component_id, qty_per_unit)
  select p.id, c.id, 1 from public.products p, public.products c where p.code = 'CH-200' and c.code = 'SEAT';
insert into public.bom_items (parent_id, component_id, qty_per_unit)
  select p.id, c.id, 4 from public.products p, public.products c where p.code = 'SEAT' and c.code = 'LEG';

-- T2: indirect BOM cycle (LEG -> CH-200 while CH-200 -> SEAT -> LEG) must be rejected
do $$ begin
  begin
    insert into public.bom_items (parent_id, component_id, qty_per_unit)
      select p.id, c.id, 1 from public.products p, public.products c where p.code = 'LEG' and c.code = 'CH-200';
    raise exception 'T2 FAIL: cycle accepted';
  exception when check_violation then raise notice 'T2 BOM cycle rejected: PASS';
  end;
end $$;

-- T3: units_to_start = ceil(required / (1 - scrap rate)), exact decimal arithmetic
insert into public.production_orders (order_no, product_id, units_required, expected_scrap_rate)
  select 'PO-1', id, 100, 0.10 from public.products where code = 'CH-200';
insert into public.production_orders (order_no, product_id, units_required, expected_scrap_rate)
  select 'PO-2', id, 90, 0.10 from public.products where code = 'CH-200';
insert into public.production_orders (order_no, product_id, units_required, expected_scrap_rate)
  select 'PO-3', id, 50, 0 from public.products where code = 'CH-200';
do $$ begin
  assert (select units_to_start from public.production_orders where order_no = 'PO-1') = 112, 'T3 100 @ 10% -> 112';
  assert (select units_to_start from public.production_orders where order_no = 'PO-2') = 100, 'T3 90 @ 10% -> 100';
  assert (select units_to_start from public.production_orders where order_no = 'PO-3') = 50, 'T3 50 @ 0% -> 50';
  raise notice 'T3 units to start: PASS (112, 100, 50)';
end $$;

-- T4: quality consistency checks on batches
do $$ declare o uuid; begin
  select id into o from public.production_orders where order_no = 'PO-1';
  insert into public.batches (order_id, started_at, units_started, units_produced, defective, second_pass, scrapped)
    values (o, now(), 112, 110, 10, 6, 4);
  begin
    insert into public.batches (order_id, started_at, units_started, units_produced, defective, second_pass, scrapped)
      values (o, now(), 112, 110, 10, 8, 4);
    raise exception 'T4 FAIL: second_pass + scrapped > defective accepted';
  exception when check_violation then null; end;
  begin
    insert into public.batches (order_id, started_at, units_started, units_produced, defective)
      values (o, now(), 100, 120, 0);
    raise exception 'T4 FAIL: produced > started accepted';
  exception when check_violation then null; end;
  raise notice 'T4 batch consistency: PASS';
end $$;

-- T5: Monday-only weeks, non-negative values, positive available time
do $$ declare pid uuid; begin
  select id into pid from public.products where code = 'CH-200';
  insert into public.demand_history (product_id, period_start, quantity) values (pid, '2026-11-23', 120);
  begin
    insert into public.demand_history (product_id, period_start, quantity) values (pid, '2026-11-25', 5);
    raise exception 'T5 FAIL: Wednesday week start accepted';
  exception when check_violation then null; end;
  begin
    insert into public.products (code, name, unit_cost) values ('X', 'X', -1);
    raise exception 'T5 FAIL: negative cost accepted';
  exception when check_violation then null; end;
  begin
    insert into public.work_stations (name, shift_min, breaks_min, maintenance_min) values ('W', 480, 400, 80);
    raise exception 'T5 FAIL: zero available time accepted';
  exception when check_violation then null; end;
  raise notice 'T5 input checks: PASS';
end $$;

-- Act as user B
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ declare n int; begin
  select count(*) into n from public.products; assert n = 0, 'T6 B sees A products';
  select count(*) into n from public.production_orders; assert n = 0, 'T6 B sees A orders';
  select count(*) into n from public.profiles; assert n = 1, 'T6 B sees other profiles';
  update public.products set name = 'changed';
  begin
    insert into public.products (user_id, code, name) values ('11111111-1111-1111-1111-111111111111', 'Z', 'Z');
    raise exception 'T6 FAIL: row created in another user''s name';
  exception when insufficient_privilege then null; end;
  raise notice 'T6 isolation between users: PASS';
end $$;

-- T7: B cannot attach A's product to B's BOM even when B knows its id
do $$ declare a_pid uuid; b_pid uuid; begin
  reset role;
  select id into a_pid from public.products where code = 'CH-200';
  set role authenticated;
  insert into public.products (code, name) values ('MY', 'Mine') returning id into b_pid;
  begin
    insert into public.bom_items (parent_id, component_id, qty_per_unit) values (b_pid, a_pid, 1);
    raise exception 'T7 FAIL: cross-user reference accepted';
  exception when foreign_key_violation then raise notice 'T7 cross-user reference blocked: PASS'; end;
end $$;

-- A's product name must be unchanged after B's update attempt
reset role;
do $$ begin
  assert (select name from public.products where code = 'CH-200') = 'Office Chair', 'T6 B changed A product';
end $$;

-- T8: anonymous visitors have no access
set role anon;
do $$ begin
  begin
    perform 1 from public.products;
    raise exception 'T8 FAIL: anon can read products';
  exception when insufficient_privilege then raise notice 'T8 anon blocked: PASS'; end;
end $$;
reset role;
