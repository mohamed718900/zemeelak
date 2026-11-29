-- Explicit table permissions.
-- Some Supabase projects no longer grant access to new tables automatically,
-- so the server (service_role) and signed-in users (authenticated) are granted
-- what they need here. Row level security still decides which rows each user sees.

grant usage on schema public to anon, authenticated, service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function is_member(uuid), has_permission(uuid, text), is_super_admin() to authenticated;
grant execute on function create_organization(text, text, text, text, text, text) to authenticated;

-- Keep channel credentials hidden from signed-in users (same rules as 0003).
revoke select, insert, update on integrations from authenticated;
grant select (org_id, channel, status, external_id, config, last_error, updated_at) on integrations to authenticated;

-- Internal helper: server only.
revoke all on function increment_unread(uuid, uuid) from public, anon, authenticated;

-- Visitors without an account never touch tables directly; the server handles them.
revoke all on all tables in schema public from anon;
