-- Stage 2: knowledge base details, channel credentials

alter table knowledge_documents
  add column if not exists size_bytes bigint not null default 0,
  add column if not exists chunk_count int not null default 0,
  add column if not exists error text;

alter table integrations
  add column if not exists external_id text,   -- e.g. WhatsApp phone number id, used to route webhooks
  add column if not exists secret text;        -- AES-256-GCM ciphertext written by the server only

-- One phone number can belong to only one business.
create unique index if not exists integrations_channel_external_id on integrations(channel, external_id) where external_id is not null;

-- Signed-in users may see channel status but never the encrypted credentials.
revoke select on integrations from authenticated;
grant select (org_id, channel, status, external_id, config, last_error, updated_at) on integrations to authenticated;
revoke insert, update on integrations from authenticated;
-- Connecting or disconnecting a channel goes through the server, which checks the team.manage permission.
drop policy if exists integ_manage on integrations;
