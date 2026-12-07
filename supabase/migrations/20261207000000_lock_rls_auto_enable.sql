-- =============================================================================
-- LinePlan — lock down Supabase's automatic-RLS helper
-- Run once in Supabase → SQL Editor.
--
-- public.rls_auto_enable() is created by Supabase when "Enable RLS on new tables
-- automatically" is chosen for a project. It runs as an event trigger and is never
-- needed through the API, but by default anyone may call it, which the Security
-- Advisor reports. Removing EXECUTE from API roles does not stop the event trigger:
-- Postgres does not check EXECUTE when a trigger fires.
-- =============================================================================

do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
