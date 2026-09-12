-- Migration: table privileges for service_role (RLS bypass role).
-- Context: the sb_secret_ API key authenticates at GoTrue (Admin API works)
-- but PostgREST requests as service_role were denied with 42501
-- ("permission denied for table participants"): earlier migrations grant
-- privileges only to `authenticated`, and this project's default privileges
-- did not extend them to service_role for CLI-pushed tables.
-- service_role still bypasses RLS (policies untouched below and elsewhere);
-- this only restores the table access the secret key is supposed to have.
-- No privileges are added for anon or authenticated.

grant usage on schema public to service_role;

grant select, insert, update, delete on all tables in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
