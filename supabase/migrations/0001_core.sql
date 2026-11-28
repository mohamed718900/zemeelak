-- Zemeelak core schema
-- Every tenant table carries org_id and is protected by row level security.
-- The server uses the service role only for public widget traffic and always
-- filters by org_id in code as well, so isolation does not rest on one layer.

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ---------- Enums ----------
create type member_role as enum ('owner','manager','employee','cs_agent','accountant');
create type conversation_status as enum ('active_ai','waiting_human','active_human','resolved');
create type conversation_priority as enum ('low','normal','high');
create type message_sender as enum ('customer','ai','agent','system');
create type channel_kind as enum ('web','whatsapp','instagram','email');
create type subscription_status as enum ('trialing','active','past_due','cancelled');
create type billing_interval as enum ('month','year');
create type integration_status as enum ('not_connected','sandbox','live','error');
create type ai_employee_kind as enum ('customer_service','accountant','sales','hr','receptionist','procurement','inventory','marketing');

-- ---------- Platform ----------
create table platform_admins (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);

create table plans (
  id text primary key,                       -- 'starter' | 'professional' | 'enterprise'
  name text not null,
  monthly_price numeric(12,2),               -- null = custom quote
  yearly_price numeric(12,2),
  currency text not null default 'EGP',
  max_ai_employees int not null,
  max_seats int,                             -- null = unlimited
  max_conversations int,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  slug text not null unique,
  widget_key text not null unique default ('ws_' || replace(gen_random_uuid()::text,'-','')),
  country text not null default 'EG',
  default_locale text not null default 'ar' check (default_locale in ('ar','en')),
  created_at timestamptz not null default now()
);

create table profiles (
  user_id uuid primary key,
  display_name text not null,
  email text not null,
  locale text not null default 'ar',
  created_at timestamptz not null default now()
);

create table memberships (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references profiles(user_id) on delete cascade,
  role member_role not null,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on memberships(user_id);

create table default_role_permissions (
  role member_role not null,
  permission text not null,
  primary key (role, permission)
);

-- Per-organisation overrides. If an org has any row for a role, those rows replace the defaults for that role.
create table role_permissions (
  org_id uuid not null references organizations(id) on delete cascade,
  role member_role not null,
  permission text not null,
  primary key (org_id, role, permission)
);

create table subscriptions (
  org_id uuid primary key references organizations(id) on delete cascade,
  plan_id text not null references plans(id),
  status subscription_status not null default 'trialing',
  interval billing_interval not null default 'month',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  provider text,                -- payment provider name, null until configured
  provider_customer_id text,
  provider_subscription_id text,
  updated_at timestamptz not null default now()
);

-- ---------- AI employees ----------
create table ai_employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  kind ai_employee_kind not null,
  enabled boolean not null default true,
  display_name text not null,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (org_id, kind)
);

create table cs_settings (
  org_id uuid primary key references organizations(id) on delete cascade,
  agent_name text not null default 'Noura',
  personality text not null default 'Warm and brief',
  languages text[] not null default array['ar','en'],
  welcome_en text not null default 'Hi, how can I help?',
  welcome_ar text not null default 'أهلًا، كيف أقدر أساعدك؟',
  working_hours text not null default '',
  escalation_keywords text[] not null default array['refund','complaint','استرجاع','شكوى'],
  response_instructions text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------- Customer service ----------
create table customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  visitor_token text,
  name text,
  email text,
  phone text,
  created_at timestamptz not null default now(),
  unique (org_id, visitor_token)
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  channel channel_kind not null default 'web',
  status conversation_status not null default 'active_ai',
  priority conversation_priority not null default 'normal',
  assigned_to uuid references profiles(user_id) on delete set null,
  intent text,
  summary text,
  unread_for_agents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on conversations(org_id, status, updated_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender message_sender not null,
  author_id uuid references profiles(user_id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  sources text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on messages(conversation_id, created_at);

create table knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  title text not null,
  storage_path text,              -- Supabase Storage object in the private 'knowledge' bucket
  mime_type text,
  status text not null default 'processing' check (status in ('processing','ready','failed')),
  approved boolean not null default false,  -- only approved documents are used to answer customers
  uploaded_by uuid references profiles(user_id),
  created_at timestamptz not null default now()
);

create table knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  document_id uuid not null references knowledge_documents(id) on delete cascade,
  content text not null,
  search_text text not null,      -- normalised by the app (Arabic letter forms unified, lower case)
  tsv tsvector generated always as (to_tsvector('simple', search_text)) stored,
  embedding vector(1024),
  created_at timestamptz not null default now()
);
create index on knowledge_chunks using gin(tsv);
create index on knowledge_chunks(org_id);

-- ---------- Business data (used by later AI employees) ----------
create table products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  sku text, name text not null, price numeric(12,2), currency text not null default 'EGP',
  created_at timestamptz not null default now()
);
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null, email text, phone text, created_at timestamptz not null default now()
);
create table transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  occurred_on date not null, amount numeric(14,2) not null, currency text not null default 'EGP',
  direction text not null check (direction in ('in','out')), category text,
  status text not null default 'draft' check (status in ('draft','posted')),
  posted_by uuid references profiles(user_id), posted_at timestamptz,
  created_at timestamptz not null default now()
);
create table invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  number text not null, customer_id uuid references customers(id),
  issued_on date not null, due_on date, net numeric(14,2) not null, tax numeric(14,2) not null default 0,
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','void')),
  unique (org_id, number)
);
create table expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  supplier_id uuid references suppliers(id), incurred_on date not null,
  net numeric(14,2) not null, tax numeric(14,2) not null default 0, category text,
  status text not null default 'draft' check (status in ('draft','approved','posted'))
);
create table employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  full_name text not null, job_title text, start_date date, created_at timestamptz not null default now()
);
create table appointments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  customer_id uuid references customers(id), starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked','confirmed','cancelled','done'))
);
create table inventory_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  product_id uuid references products(id) on delete cascade, warehouse text not null default 'main',
  quantity numeric(14,3) not null default 0, reorder_level numeric(14,3)
);

-- ---------- Integrations, usage, logs ----------
create table integrations (
  org_id uuid not null references organizations(id) on delete cascade,
  channel text not null,               -- 'whatsapp' | 'instagram' | 'email' | 'google_calendar' | ...
  status integration_status not null default 'not_connected',
  config jsonb not null default '{}'::jsonb,  -- non-secret settings only; secrets live in Vault / env
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (org_id, channel)
);

create table ai_usage (
  id bigint generated always as identity primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  employee ai_employee_kind not null,
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  created_at timestamptz not null default now()
);

create table activity_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  actor text not null,
  actor_type text not null check (actor_type in ('user','ai','system')),
  action text not null,
  target_type text not null,
  target_id uuid,
  created_at timestamptz not null default now()
);
create index on activity_logs(org_id, created_at desc);

-- Append-only audit trail for financial and sensitive actions.
create table audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Permission helpers ----------
create or replace function is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

create or replace function is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = p_org and user_id = auth.uid());
$$;

create or replace function has_permission(p_org uuid, p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.org_id = p_org and m.user_id = auth.uid()
      and (
        exists (select 1 from role_permissions rp where rp.org_id = p_org and rp.role = m.role and rp.permission = p_perm)
        or (
          not exists (select 1 from role_permissions rp where rp.org_id = p_org and rp.role = m.role)
          and exists (select 1 from default_role_permissions d where d.role = m.role and d.permission = p_perm)
        )
      )
  );
$$;

insert into default_role_permissions(role, permission) values
  ('owner','inbox.read'),('owner','inbox.reply'),('owner','inbox.assign'),('owner','cs.configure'),('owner','knowledge.manage'),
  ('owner','finance.read'),('owner','finance.approve'),('owner','billing.manage'),('owner','team.manage'),
  ('manager','inbox.read'),('manager','inbox.reply'),('manager','inbox.assign'),('manager','cs.configure'),('manager','knowledge.manage'),('manager','finance.read'),
  ('employee','inbox.read'),
  ('cs_agent','inbox.read'),('cs_agent','inbox.reply'),
  ('accountant','finance.read'),('accountant','finance.approve');

insert into plans(id, name, monthly_price, yearly_price, max_ai_employees, max_seats, max_conversations) values
  ('starter','Starter', null, null, 1, 2, 2500),
  ('professional','Professional', null, null, 4, 10, 10000),
  ('enterprise','Enterprise', null, null, 8, null, null);

-- ---------- Row level security ----------
alter table organizations enable row level security;
alter table profiles enable row level security;
alter table memberships enable row level security;
alter table role_permissions enable row level security;
alter table default_role_permissions enable row level security;
alter table plans enable row level security;
alter table platform_admins enable row level security;
alter table subscriptions enable row level security;
alter table ai_employees enable row level security;
alter table cs_settings enable row level security;
alter table customers enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table knowledge_documents enable row level security;
alter table knowledge_chunks enable row level security;
alter table products enable row level security;
alter table suppliers enable row level security;
alter table transactions enable row level security;
alter table invoices enable row level security;
alter table expenses enable row level security;
alter table employees enable row level security;
alter table appointments enable row level security;
alter table inventory_items enable row level security;
alter table integrations enable row level security;
alter table ai_usage enable row level security;
alter table activity_logs enable row level security;
alter table audit_logs enable row level security;

create policy plans_read on plans for select to authenticated using (true);
create policy plans_admin on plans for all to authenticated using (is_super_admin()) with check (is_super_admin());
create policy defaults_read on default_role_permissions for select to authenticated using (true);
create policy admins_self on platform_admins for select to authenticated using (user_id = auth.uid());

create policy org_read on organizations for select to authenticated using (is_member(id) or is_super_admin());
create policy org_update on organizations for update to authenticated using (has_permission(id,'team.manage')) with check (has_permission(id,'team.manage'));

create policy profile_self on profiles for select to authenticated using (
  user_id = auth.uid() or exists (select 1 from memberships a join memberships b on a.org_id = b.org_id where a.user_id = auth.uid() and b.user_id = profiles.user_id)
);
create policy profile_update_self on profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy members_read on memberships for select to authenticated using (is_member(org_id) or is_super_admin());
create policy members_manage on memberships for all to authenticated using (has_permission(org_id,'team.manage')) with check (has_permission(org_id,'team.manage'));
create policy roleperm_read on role_permissions for select to authenticated using (is_member(org_id));
create policy roleperm_manage on role_permissions for all to authenticated using (has_permission(org_id,'team.manage')) with check (has_permission(org_id,'team.manage'));

create policy subs_read on subscriptions for select to authenticated using (has_permission(org_id,'billing.manage') or is_super_admin());

create policy aiemp_read on ai_employees for select to authenticated using (is_member(org_id));
create policy aiemp_manage on ai_employees for all to authenticated using (has_permission(org_id,'team.manage')) with check (has_permission(org_id,'team.manage'));
create policy cs_read on cs_settings for select to authenticated using (is_member(org_id));
create policy cs_manage on cs_settings for update to authenticated using (has_permission(org_id,'cs.configure')) with check (has_permission(org_id,'cs.configure'));

create policy cust_read on customers for select to authenticated using (has_permission(org_id,'inbox.read'));
create policy cust_update on customers for update to authenticated using (has_permission(org_id,'inbox.reply')) with check (has_permission(org_id,'inbox.reply'));
create policy conv_read on conversations for select to authenticated using (has_permission(org_id,'inbox.read'));
create policy conv_update on conversations for update to authenticated using (has_permission(org_id,'inbox.reply')) with check (has_permission(org_id,'inbox.reply'));
create policy msg_read on messages for select to authenticated using (has_permission(org_id,'inbox.read'));
create policy msg_agent_insert on messages for insert to authenticated with check (
  has_permission(org_id,'inbox.reply') and sender = 'agent' and author_id = auth.uid()
  and exists (select 1 from conversations c where c.id = conversation_id and c.org_id = messages.org_id)
);

create policy kdoc_read on knowledge_documents for select to authenticated using (is_member(org_id));
create policy kdoc_manage on knowledge_documents for all to authenticated using (has_permission(org_id,'knowledge.manage')) with check (has_permission(org_id,'knowledge.manage'));
create policy kchunk_read on knowledge_chunks for select to authenticated using (is_member(org_id));
create policy kchunk_manage on knowledge_chunks for all to authenticated using (has_permission(org_id,'knowledge.manage')) with check (has_permission(org_id,'knowledge.manage'));

create policy fin_tx_read on transactions for select to authenticated using (has_permission(org_id,'finance.read'));
create policy fin_tx_write on transactions for all to authenticated using (has_permission(org_id,'finance.approve')) with check (has_permission(org_id,'finance.approve'));
create policy fin_inv_read on invoices for select to authenticated using (has_permission(org_id,'finance.read'));
create policy fin_inv_write on invoices for all to authenticated using (has_permission(org_id,'finance.approve')) with check (has_permission(org_id,'finance.approve'));
create policy fin_exp_read on expenses for select to authenticated using (has_permission(org_id,'finance.read'));
create policy fin_exp_write on expenses for all to authenticated using (has_permission(org_id,'finance.approve')) with check (has_permission(org_id,'finance.approve'));

create policy biz_products on products for all to authenticated using (is_member(org_id)) with check (is_member(org_id));
create policy biz_suppliers on suppliers for all to authenticated using (is_member(org_id)) with check (is_member(org_id));
create policy biz_employees on employees for select to authenticated using (has_permission(org_id,'team.manage'));
create policy biz_appointments on appointments for all to authenticated using (is_member(org_id)) with check (is_member(org_id));
create policy biz_inventory on inventory_items for all to authenticated using (is_member(org_id)) with check (is_member(org_id));

create policy integ_read on integrations for select to authenticated using (is_member(org_id));
create policy integ_manage on integrations for all to authenticated using (has_permission(org_id,'team.manage')) with check (has_permission(org_id,'team.manage'));
create policy usage_read on ai_usage for select to authenticated using (has_permission(org_id,'billing.manage') or is_super_admin());
create policy activity_read on activity_logs for select to authenticated using (is_member(org_id) or is_super_admin());
create policy audit_read on audit_logs for select to authenticated using (has_permission(org_id,'finance.approve') or is_super_admin());
-- audit_logs has no insert/update/delete policies for users: only the server writes it.

-- ---------- Knowledge search (called by the server with an explicit org) ----------
create or replace function match_knowledge(p_org uuid, p_terms text[], p_limit int default 10)
returns table (chunk_id uuid, document_id uuid, title text, content text, score real)
language plpgsql stable set search_path = public as $$
declare q tsquery;
begin
  -- OR-query of sanitised prefix terms, e.g. 'deliver:* | jeddah:*'
  select to_tsquery('simple', string_agg(t || ':*', ' | '))
    into q
    from (select regexp_replace(x, '[^[:alnum:]\u0600-\u06FF]', '', 'g') as t from unnest(p_terms) x) s
   where length(t) > 1;
  if q is null then return; end if;
  return query
    select c.id, d.id, d.title, c.content, ts_rank(c.tsv, q)::real
    from knowledge_chunks c
    join knowledge_documents d on d.id = c.document_id
    where c.org_id = p_org and d.org_id = p_org and d.approved and d.status = 'ready' and c.tsv @@ q
    order by 5 desc
    limit least(p_limit, 20);
end; $$;

-- ---------- Housekeeping ----------
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger conversations_touch before update on conversations for each row execute function touch_updated_at();
