import { describe, it, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";
import path from "path";

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";
const ownerA = "00000000-0000-4000-8000-0000000000a1", agentA = "00000000-0000-4000-8000-0000000000a2";
const accountantA = "00000000-0000-4000-8000-0000000000a3", ownerB = "00000000-0000-4000-8000-0000000000b1";
let db: PGlite;

async function as<T>(user: string, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  try { return (await db.query<T>(sql, params)).rows; } finally { await db.exec("reset role;"); }
}

beforeAll(async () => {
  db = new PGlite();
  // Minimal stand-in for what Supabase provides: roles and auth.uid()
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `);
  // pgvector is not bundled with the embedded test database; the vector column is not under test here.
  const sql = readFileSync(path.join(__dirname, "../supabase/migrations/0001_core.sql"), "utf8")
    .replace(/create extension if not exists (vector|pgcrypto);/g, "")
    .replace(/vector\(1024\)/g, "real[]");
  await db.exec(sql);
  // Supabase grants these by default; 0002 then revokes what users must not call.
  await db.exec(`
    grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant execute on all functions in schema public to authenticated;`);
  await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations/0002_functions.sql"), "utf8"));
  await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations/0003_stage2.sql"), "utf8"));
  // 0004 assumes Supabase's standard roles; simulate a project with NO automatic grants first.
  await db.exec("revoke all on all tables in schema public from authenticated, anon;");
  await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations/0004_grants.sql"), "utf8"));
  await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations/0005_sales.sql"), "utf8"));
  await db.exec(`
    insert into organizations(id, name, slug) values ('${A}','Bayt Al Qahwa','bayt'), ('${B}','Smile Studio','smile');
    insert into profiles(user_id, display_name, email) values
      ('${ownerA}','Faisal','f@a'),('${agentA}','Sara','s@a'),('${accountantA}','Lina','l@a'),('${ownerB}','Nada','n@b');
    insert into memberships values ('${A}','${ownerA}','owner'),('${A}','${agentA}','cs_agent'),('${A}','${accountantA}','accountant'),('${B}','${ownerB}','owner');
    insert into customers(id, org_id, visitor_token, name) values
      ('10000000-0000-4000-8000-00000000000a','${A}','tok_a','Reem'), ('10000000-0000-4000-8000-00000000000b','${B}','tok_b','Omar');
    insert into conversations(id, org_id, customer_id) values
      ('20000000-0000-4000-8000-00000000000a','${A}','10000000-0000-4000-8000-00000000000a'),
      ('20000000-0000-4000-8000-00000000000b','${B}','10000000-0000-4000-8000-00000000000b');
    insert into messages(org_id, conversation_id, sender, body) values
      ('${A}','20000000-0000-4000-8000-00000000000a','customer','Do you deliver to Jeddah?'),
      ('${B}','20000000-0000-4000-8000-00000000000b','customer','How much is cleaning?');
    insert into knowledge_documents(id, org_id, title, status, approved) values
      ('30000000-0000-4000-8000-00000000000a','${A}','Delivery policy','ready',true),
      ('30000000-0000-4000-8000-0000000000aa','${A}','Draft policy','ready',false);
    insert into knowledge_chunks(org_id, document_id, content, search_text) values
      ('${A}','30000000-0000-4000-8000-00000000000a','We deliver to Jeddah in 2 to 3 days','we deliver to jeddah in 2 to 3 days'),
      ('${A}','30000000-0000-4000-8000-0000000000aa','Secret draft: we deliver free to Jeddah','secret draft: we deliver free to jeddah');
    insert into transactions(org_id, occurred_on, amount, direction) values ('${A}', current_date, 100, 'in');
  `);
});

describe("row level security", () => {
  it("each owner sees only their own organisation's conversations and messages", async () => {
    expect((await as<{ org_id: string }>(ownerA, "select org_id from conversations")).map((r) => r.org_id)).toEqual([A]);
    expect((await as<{ org_id: string }>(ownerB, "select org_id from conversations")).map((r) => r.org_id)).toEqual([B]);
    expect((await as(ownerB, "select * from messages where org_id = $1", [A]))).toHaveLength(0);
  });

  it("a user cannot update another organisation's conversation", async () => {
    const rows = await as(ownerB, "update conversations set status = 'resolved' where org_id = $1 returning id", [A]);
    expect(rows).toHaveLength(0);
  });

  it("a user cannot insert messages into another organisation", async () => {
    await expect(as(ownerB, "insert into messages(org_id, conversation_id, sender, author_id, body) values ($1,'20000000-0000-4000-8000-00000000000a','agent',$2,'hi')", [A, ownerB])).rejects.toThrow();
  });

  it("an agent cannot post as the AI or as someone else", async () => {
    await expect(as(agentA, "insert into messages(org_id, conversation_id, sender, author_id, body) values ($1,'20000000-0000-4000-8000-00000000000a','ai',$2,'fake')", [A, agentA])).rejects.toThrow();
    await expect(as(agentA, "insert into messages(org_id, conversation_id, sender, author_id, body) values ($1,'20000000-0000-4000-8000-00000000000a','agent',$2,'fake')", [A, ownerA])).rejects.toThrow();
    const ok = await as(agentA, "insert into messages(org_id, conversation_id, sender, author_id, body) values ($1,'20000000-0000-4000-8000-00000000000a','agent',$2,'Hello') returning id", [A, agentA]);
    expect(ok).toHaveLength(1);
  });

  it("role permissions apply: the accountant cannot read the inbox, the agent cannot read finance", async () => {
    expect(await as(accountantA, "select * from conversations")).toHaveLength(0);
    expect(await as(agentA, "select * from transactions")).toHaveLength(0);
    expect(await as(accountantA, "select * from transactions")).toHaveLength(1);
  });

  it("per-organisation overrides replace role defaults", async () => {
    await db.exec(`insert into role_permissions values ('${A}','accountant','inbox.read')`);
    expect(await as(accountantA, "select * from conversations")).toHaveLength(1);
    expect(await as(accountantA, "select * from transactions")).toHaveLength(0); // override replaced the defaults
    await db.exec(`delete from role_permissions where org_id = '${A}'`);
  });

  it("users cannot write to the audit log", async () => {
    await expect(as(ownerA, "insert into audit_logs(org_id, action, entity) values ($1,'x','y')", [A])).rejects.toThrow();
  });

  it("knowledge search only returns approved documents of the requested organisation", async () => {
    const rows = (await db.query<{ title: string }>("select title from match_knowledge($1, $2)", [A, ["deliver", "jeddah"]])).rows;
    expect(rows.map((r) => r.title)).toEqual(["Delivery policy"]);
    expect((await db.query("select * from match_knowledge($1, $2)", [B, ["deliver", "jeddah"]])).rows).toHaveLength(0);
  });

  it("sign-up creates a workspace owned by the new user, with a trial, and only once", async () => {
    const newUser = "00000000-0000-4000-8000-0000000000c1";
    const [{ create_organization: org }] = await as<{ create_organization: string }>(newUser, "select create_organization('Tamr Dates Co.', 'Huda', 'huda@tamr.example')");
    const mine = await as<{ name: string }>(newUser, "select name from organizations");
    expect(mine.map((r) => r.name)).toEqual(["Tamr Dates Co."]);
    const sub = (await db.query<{ status: string; plan_id: string }>("select status, plan_id from subscriptions where org_id = $1", [org])).rows[0];
    expect(sub).toEqual({ status: "trialing", plan_id: "professional" });
    await expect(as(newUser, "select create_organization('Second', 'Huda', 'h@t')")).rejects.toThrow(/already owns/);
    await expect(as("00000000-0000-4000-8000-0000000000c2", "select create_organization('Big Co', 'X', 'x@y', 'EG', 'en', 'enterprise')")).rejects.toThrow(/self-serve/);
  });

  it("users cannot call internal helpers", async () => {
    await expect(as(ownerB, "select increment_unread($1, '20000000-0000-4000-8000-00000000000a')", [A])).rejects.toThrow();
  });

  it("signed-in users can see channel status but never the encrypted credentials", async () => {
    await db.exec(`insert into integrations(org_id, channel, status, external_id, secret) values ('${A}','whatsapp','live','123456789','v1.secret')`);
    const ok = await as<{ status: string }>(ownerA, "select status, external_id from integrations where org_id = $1", [A]);
    expect(ok).toEqual([{ status: "live", external_id: "123456789" }]);
    await expect(as(ownerA, "select secret from integrations")).rejects.toThrow();
    await expect(as(ownerA, "update integrations set status = 'not_connected' where org_id = $1", [A])).rejects.toThrow();
    expect(await as(ownerB, "select status from integrations")).toHaveLength(0);
  });

  it("a WhatsApp number can only be connected to one business", async () => {
    await expect(db.exec(`insert into integrations(org_id, channel, status, external_id) values ('${B}','whatsapp','live','123456789')`)).rejects.toThrow();
  });

  it("sales data is private to each business and editable only by sales managers", async () => {
    await db.exec(`
      insert into opportunities(id, org_id, customer_id, title, value) values ('40000000-0000-4000-8000-00000000000a','${A}','10000000-0000-4000-8000-00000000000a','Wholesale beans', 38000);
      insert into approvals(id, org_id, employee, kind, title) values ('50000000-0000-4000-8000-00000000000a','${A}','sales','followup.send','Follow-up');
    `);
    expect(await as(ownerA, "select id from opportunities")).toHaveLength(1);
    expect(await as(ownerB, "select id from opportunities")).toHaveLength(0);
    expect(await as(agentA, "select id from opportunities")).toHaveLength(1); // agents can read leads
    expect(await as(agentA, "update opportunities set value = 1 where org_id = $1 returning id", [A])).toHaveLength(0); // but not change them
    expect(await as(accountantA, "select id from opportunities")).toHaveLength(0);
    expect(await as(ownerA, "update opportunities set stage = 'won' where org_id = $1 returning id", [A])).toHaveLength(1);
    expect(await as(agentA, "update approvals set status = 'approved' where org_id = $1 returning id", [A])).toHaveLength(0);
    expect(await as(ownerB, "select id from approvals")).toHaveLength(0);
    await expect(as(ownerA, "insert into opportunity_activities(org_id, opportunity_id, kind, author_type, body) values ($1,'40000000-0000-4000-8000-00000000000a','ai','ai','fake AI note')", [A])).rejects.toThrow();
  });

  it("only billing managers can change tax settings", async () => {
    await expect(as(agentA, "insert into tax_settings(org_id, enabled, rate) values ($1, true, 14)", [A])).rejects.toThrow();
    expect(await as(ownerA, "insert into tax_settings(org_id, enabled, rate) values ($1, true, 14) returning rate", [A])).toHaveLength(1);
  });

  it("anonymous visitors have no direct table access", async () => {
    await db.exec("set role anon;");
    await expect(db.query("select * from conversations")).rejects.toThrow();
    await db.exec("reset role;");
  });
});
