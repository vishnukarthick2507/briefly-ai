-- Briefly AI — restore PostgREST API privileges on production tables.
--
-- Production tables are owned by postgres and got no SELECT/INSERT/UPDATE/DELETE
-- grants for anon, authenticated or service_role. With RLS enabled this made
-- every API query fail with "permission denied for table ...", including
-- GET /api/projects (HTTP 500). Grant only the DML privileges PostgREST needs.
-- TRUNCATE is intentionally not granted. RLS policies still restrict all rows.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- The service-role key is used only on the server. Grant RPC execute so server
-- tasks (audit/email helpers) work the same way as on a standard Supabase stack.
grant execute on all functions in schema public to service_role;

-- Future tables/functions created by migrations (role postgres) must get the
-- same baseline grants; otherwise new objects break the API again.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to anon, authenticated, service_role;
