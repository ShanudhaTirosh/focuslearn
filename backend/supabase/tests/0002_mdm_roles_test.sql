-- 0002_mdm_roles_test.sql
-- Role-based pgTAP authorization tests (student, guardian, teacher, it_admin, anon)

begin;
select plan(6);

-- Verify helper functions have hardened search_path
select ok(
  exists (
    select 1 from pg_proc
    where proname = 'current_user_role'
      and pronamespace = 'public'::regnamespace
      and prosecdef = true
      and proconfig @> array['search_path=""']
  ),
  'current_user_role() is SECURITY DEFINER with empty search_path'
);

select ok(
  exists (
    select 1 from pg_proc
    where proname = 'is_admin'
      and pronamespace = 'public'::regnamespace
      and prosecdef = true
      and proconfig @> array['search_path=""']
  ),
  'is_admin() is SECURITY DEFINER with empty search_path'
);

select ok(
  exists (
    select 1 from pg_proc
    where proname = 'is_guardian_of'
      and pronamespace = 'public'::regnamespace
      and prosecdef = true
      and proconfig @> array['search_path=""']
  ),
  'is_guardian_of() is SECURITY DEFINER with empty search_path'
);

-- Verify anon cannot read sensitive tables
set local role anon;
select is((select count(*)::int from public.managed_notification_logs), 0, 'anon sees 0 managed_notification_logs');
select is((select count(*)::int from public.device_commands), 0, 'anon sees 0 device_commands');
select is((select count(*)::int from public.consents), 0, 'anon sees 0 consents');

reset role;
select * from finish();
rollback;
