-- Run after schema.test.sql (it reuses users A and B). See README.md.
-- T9: account deletion removes the caller and all their data, and nothing of anyone else
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select eoq_cap_at_capacity from public.settings where user_id = auth.uid()) = false, 'T9 default cap';
end $$;
select public.delete_my_account();
reset role;
do $$ begin
  assert (select count(*) from auth.users where id = '11111111-1111-1111-1111-111111111111') = 0, 'T9 user gone';
  assert (select count(*) from public.products where user_id = '11111111-1111-1111-1111-111111111111') = 0, 'T9 products gone';
  assert (select count(*) from public.batches where user_id = '11111111-1111-1111-1111-111111111111') = 0, 'T9 batches gone';
  assert (select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 0, 'T9 profile gone';
  assert (select count(*) from public.products where user_id = '22222222-2222-2222-2222-222222222222') = 1, 'T9 other user kept';
  raise notice 'T9 account deletion: PASS';
end $$;
-- T10: anonymous callers cannot run it
set role anon;
do $$ begin
  begin perform public.delete_my_account(); raise exception 'T10 FAIL';
  exception when insufficient_privilege then raise notice 'T10 anon cannot delete accounts: PASS'; end;
end $$;
reset role;
