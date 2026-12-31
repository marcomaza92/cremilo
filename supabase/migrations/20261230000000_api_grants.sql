-- The app reads and writes through Supabase's API roles. Production got these permissions by
-- default when its tables were made; a database built today does not, so they are stated here.
-- Row level security still decides which rows a signed-in user can touch.
grant select, insert, update, delete on all tables in schema public
  to anon, authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
