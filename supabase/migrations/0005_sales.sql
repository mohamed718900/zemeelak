-- Stage 3a: hiring AI employees, approvals queue, Sales Manager

-- ---------- Permissions ----------
insert into default_role_permissions(role, permission) values
  ('owner','sales.read'),('owner','sales.manage'),('owner','approvals.decide'),
  ('manager','sales.read'),('manager','sales.manage'),('manager','approvals.decide'),
  ('employee','sales.read'),
  ('cs_agent','sales.read')
on conflict do nothing;

-- ---------- Approvals: anything an AI employee drafts that leaves the building ----------
create table approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  employee ai_employee_kind not null,
  kind text not null,                    -- e.g. 'followup.send'
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  result text,
  decided_by uuid references profiles(user_id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on approvals(org_id, status, created_at desc);

-- ---------- Sales ----------
create type opportunity_stage as enum ('new','qualified','quote_sent','negotiation','won','lost');

create table opportunities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  value numeric(14,2) not null default 0 check (value >= 0),
  currency text not null default 'EGP',
  stage opportunity_stage not null default 'new',
  source text not null default 'manual',      -- 'web' | 'whatsapp' | 'manual'
  owner_id uuid references profiles(user_id) on delete set null,
  score int not null default 0 check (score between 0 and 100),
  score_reason text,
  next_action text,
  next_action_at date,
  lost_reason text,
  closed_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on opportunities(org_id, stage, updated_at desc);
create index on opportunities(org_id, customer_id);

create table opportunity_activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  kind text not null check (kind in ('note','stage','ai','message','quote','system')),
  author_type text not null check (author_type in ('user','ai','system')),
  author_id uuid,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on opportunity_activities(opportunity_id, created_at);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  number text not null,
  status text not null default 'draft' check (status in ('draft','sent','accepted','declined')),
  currency text not null default 'EGP',
  lines jsonb not null default '[]'::jsonb,    -- [{description, quantity, unitPrice}]
  tax_label text,
  tax_rate numeric(5,2),                       -- null when no tax is configured
  subtotal numeric(14,2) not null,
  tax numeric(14,2) not null default 0,
  total numeric(14,2) not null,
  valid_until date,
  notes text,
  created_by uuid references profiles(user_id),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, number)
);

-- Tax is never assumed: until a business configures it, quotations carry no tax.
create table tax_settings (
  org_id uuid primary key references organizations(id) on delete cascade,
  enabled boolean not null default false,
  label text not null default 'VAT',
  rate numeric(5,2) check (rate >= 0 and rate <= 100),
  updated_by uuid references profiles(user_id),
  updated_at timestamptz not null default now()
);

create table sales_targets (
  org_id uuid not null references organizations(id) on delete cascade,
  month date not null,                          -- first day of the month
  amount numeric(14,2) not null check (amount >= 0),
  primary key (org_id, month)
);

-- ---------- Row level security ----------
alter table approvals enable row level security;
alter table opportunities enable row level security;
alter table opportunity_activities enable row level security;
alter table quotes enable row level security;
alter table tax_settings enable row level security;
alter table sales_targets enable row level security;

create policy appr_read on approvals for select to authenticated using (is_member(org_id));
create policy appr_decide on approvals for update to authenticated using (has_permission(org_id,'approvals.decide')) with check (has_permission(org_id,'approvals.decide'));

create policy opp_read on opportunities for select to authenticated using (has_permission(org_id,'sales.read'));
create policy opp_write on opportunities for all to authenticated using (has_permission(org_id,'sales.manage')) with check (has_permission(org_id,'sales.manage'));
create policy oppact_read on opportunity_activities for select to authenticated using (has_permission(org_id,'sales.read'));
create policy oppact_write on opportunity_activities for insert to authenticated with check (has_permission(org_id,'sales.manage') and author_type = 'user' and author_id = auth.uid());
create policy quote_read on quotes for select to authenticated using (has_permission(org_id,'sales.read'));
create policy quote_write on quotes for all to authenticated using (has_permission(org_id,'sales.manage')) with check (has_permission(org_id,'sales.manage'));
create policy tax_read on tax_settings for select to authenticated using (is_member(org_id));
create policy tax_write on tax_settings for all to authenticated using (has_permission(org_id,'billing.manage')) with check (has_permission(org_id,'billing.manage'));
create policy target_read on sales_targets for select to authenticated using (has_permission(org_id,'sales.read'));
create policy target_write on sales_targets for all to authenticated using (has_permission(org_id,'sales.manage')) with check (has_permission(org_id,'sales.manage'));

-- Explicit grants (see 0004): server full access, signed-in users through RLS, visitors none.
grant all privileges on approvals, opportunities, opportunity_activities, quotes, tax_settings, sales_targets to service_role;
grant select, insert, update, delete on approvals, opportunities, opportunity_activities, quotes, tax_settings, sales_targets to authenticated;
revoke all on approvals, opportunities, opportunity_activities, quotes, tax_settings, sales_targets from anon;

create trigger opportunities_touch before update on opportunities for each row execute function touch_updated_at();
