-- =============================================================================
-- LinePlan — EOQ capacity cap setting and self-service account deletion
-- Run once in Supabase → SQL Editor (after the initial schema).
-- =============================================================================

begin;

-- Option from the project report (section 2.2.2): cap EOQ orders at the weekly capacity.
alter table public.settings
  add column if not exists eoq_cap_at_capacity boolean not null default false;

-- GDPR right to erasure: a signed-in user can delete their own account and all its data.
-- Runs with elevated rights only to remove the caller's own auth user; everything the
-- user owns is removed by ON DELETE CASCADE.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You must be signed in to delete your account.' using errcode = '42501';
  end if;
  -- Production orders block product deletion (ON DELETE RESTRICT), so remove them first.
  delete from public.production_orders where user_id = uid;
  delete from public.products where user_id = uid;
  delete from public.work_stations where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

commit;
