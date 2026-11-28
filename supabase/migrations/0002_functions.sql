-- Server helpers and sign-up flow

create or replace function increment_unread(p_org uuid, p_conversation uuid) returns void
language sql security definer set search_path = public as $$
  update conversations set unread_for_agents = unread_for_agents + 1, updated_at = now()
  where org_id = p_org and id = p_conversation;
$$;
revoke all on function increment_unread(uuid, uuid) from public, authenticated, anon;

-- Called by a signed-in user right after sign-up. Creates their workspace,
-- makes them owner, starts a trial and switches on the customer service employee.
create or replace function create_organization(p_name text, p_display_name text, p_email text, p_country text default 'SA', p_locale text default 'ar', p_plan text default 'professional')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_org uuid;
  v_slug text;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  if char_length(coalesce(trim(p_name), '')) = 0 then raise exception 'company name required'; end if;
  if p_plan not in ('starter','professional') then raise exception 'plan not available for self-serve sign-up'; end if;
  if exists (select 1 from memberships where user_id = v_user and role = 'owner') then raise exception 'user already owns a workspace'; end if;

  v_slug := regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g') || '-' || substr(replace(gen_random_uuid()::text,'-',''), 1, 6);
  insert into profiles(user_id, display_name, email, locale) values (v_user, p_display_name, p_email, p_locale)
    on conflict (user_id) do update set display_name = excluded.display_name;
  insert into organizations(name, slug, country, default_locale) values (trim(p_name), v_slug, p_country, p_locale) returning id into v_org;
  insert into memberships(org_id, user_id, role) values (v_org, v_user, 'owner');
  insert into cs_settings(org_id) values (v_org);
  insert into ai_employees(org_id, kind, display_name) values (v_org, 'customer_service', 'Noura');
  insert into subscriptions(org_id, plan_id, status, trial_ends_at) values (v_org, p_plan, 'trialing', now() + interval '14 days');
  insert into integrations(org_id, channel, status) values (v_org,'web','live'),(v_org,'whatsapp','not_connected'),(v_org,'instagram','not_connected'),(v_org,'email','not_connected');
  insert into audit_logs(org_id, user_id, action, entity, entity_id) values (v_org, v_user, 'organization.created', 'organizations', v_org);
  return v_org;
end; $$;
grant execute on function create_organization(text, text, text, text, text, text) to authenticated;

-- Private storage for knowledge documents: objects live under '<org_id>/...'
-- (Runs only on Supabase, where the storage schema exists.)
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('knowledge', 'knowledge', false) on conflict (id) do nothing;
    execute $p$create policy knowledge_read on storage.objects for select to authenticated
      using (bucket_id = 'knowledge' and is_member(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy knowledge_write on storage.objects for insert to authenticated
      with check (bucket_id = 'knowledge' and has_permission(((storage.foldername(name))[1])::uuid, 'knowledge.manage'))$p$;
    execute $p$create policy knowledge_delete on storage.objects for delete to authenticated
      using (bucket_id = 'knowledge' and has_permission(((storage.foldername(name))[1])::uuid, 'knowledge.manage'))$p$;
  end if;
end $$;
