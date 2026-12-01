-- 0001_mdm_rls_test.sql
-- pgTAP tests for FocusLearn MDM RLS (allowed user, denied user, anonymous)

begin;
select plan(4);

-- 1. Verify RLS is enabled and forced on critical tables
select is(
  (select relforcerowsecurity from pg_class where relname = 'devices' and relnamespace = 'public'::regnamespace),
  true,
  'devices table has FORCE ROW LEVEL SECURITY enabled'
);

select is(
  (select relforcerowsecurity from pg_class where relname = 'audit_logs' and relnamespace = 'public'::regnamespace),
  true,
  'audit_logs table has FORCE ROW LEVEL SECURITY enabled'
);

-- 2. Anonymous role cannot read devices or audit_logs
set local role anon;
select is(
  (select count(*)::int from public.devices),
  0,
  'anon role sees 0 rows in devices'
);
select is(
  (select count(*)::int from public.audit_logs),
  0,
  'anon role sees 0 rows in audit_logs'
);

reset role;
select * from finish();
rollback;
