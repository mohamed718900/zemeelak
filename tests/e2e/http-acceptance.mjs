// End-to-end check against a running server in demo mode:
//   npm run build && DEMO_MODE=true WHATSAPP_APP_SECRET=e2e-secret WHATSAPP_VERIFY_TOKEN=e2e-verify npx next start -p 3100
//   BASE=http://localhost:3100 node tests/e2e/http-acceptance.mjs
const BASE = process.env.BASE ?? "http://localhost:3100";
const KEY_A = "ws_baytalqahwa_demo", KEY_B = "ws_smilestudio_demo";
const OWNER_A = "00000000-0000-4000-8000-0000000000a1", AGENT_A = "00000000-0000-4000-8000-0000000000a2", ACCT_A = "00000000-0000-4000-8000-0000000000a3", OWNER_B = "00000000-0000-4000-8000-0000000000b1";
const token = "e2e" + Math.random().toString(36).slice(2).padEnd(20, "x");
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ✓", name); } else { fail++; console.log("  ✗", name, extra); } };
const as = (user) => ({ cookie: `zm_demo_user=${user}` });
// Each call looks like a different visitor (own IP) so the per-IP limit only bites in the rate-limit test.
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const req = (path, opts = {}) => fetch(BASE + path, { ...opts, headers: { "content-type": "application/json", "x-forwarded-for": ip(), ...(opts.headers ?? {}) } });

const r1 = await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token, text: "Do you deliver to Alexandria?" }) });
const j1 = await r1.json();
ok("1-3 customer message accepted and saved", r1.status === 200 && j1.messages?.[0]?.sender === "customer");
ok("4-6 AI reply from knowledge base returned to chat", j1.messages?.[1]?.sender === "ai" && j1.messages[1].sources.includes("Delivery policy.pdf"), JSON.stringify(j1));
const conv = j1.conversationId;

const th = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${token}`)).json();
ok("widget reload shows the same conversation", th.messages.length === 2 && th.demo === true);

const list = await (await req("/api/conversations", { headers: as(OWNER_A) })).json();
ok("7 owner sees the conversation in the inbox", list.conversations.some((c) => c.id === conv));

const rep = await req(`/api/conversations/${conv}/messages`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ text: "Hi, Karim here. Yes, 2 to 3 days." }) });
ok("8 owner replies manually", rep.status === 201);
const th2 = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${token}`)).json();
ok("   customer receives the manual reply", th2.messages.some((m) => m.sender === "agent"));

const asg = await req(`/api/conversations/${conv}`, { method: "PATCH", headers: as(OWNER_A), body: JSON.stringify({ assignedTo: AGENT_A }) });
ok("9 conversation assigned to a human agent", asg.status === 200 && (await asg.json()).conversation.assignedTo === AGENT_A);

const res = await req(`/api/conversations/${conv}`, { method: "PATCH", headers: as(AGENT_A), body: JSON.stringify({ status: "resolved" }) });
ok("10 conversation marked resolved", res.status === 200);

const again = await (await req(`/api/conversations/${conv}`, { headers: as(OWNER_A) })).json();
ok("11-12 history persists across requests and can be reviewed", again.messages.map((m) => m.sender).join() === "customer,ai,agent" && again.conversation.status === "resolved");

const unk = await (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "u", text: "Do you sell camel milk chocolate?" }) })).json();
ok("unknown question gets an honest answer", /rather not guess/.test(unk.messages?.[1]?.body ?? ""));

const hum = await (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "h", text: "عايز أكلم حد من الموظفين" }) })).json();
ok("human escalation in Arabic with confirmation", hum.handedOver === true && /المرجع/.test(hum.messages?.[1]?.body ?? ""));

ok("invalid input rejected (empty)", (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token, text: "  " }) })).status === 400);
ok("invalid input rejected (bad JSON)", (await fetch(BASE + "/api/widget/messages", { method: "POST", body: "{nope" })).status === 400);
ok("unknown workspace rejected", (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: "ws_nothere", visitorToken: token, text: "hi" }) })).status === 404);

ok("unauthorised inbox access → 401", (await req("/api/conversations")).status === 401);
ok("forged cookie → 401", (await req("/api/conversations", { headers: as("00000000-0000-4000-8000-0000000000ff") })).status === 401);
ok("other business cannot read the conversation → 404", (await req(`/api/conversations/${conv}`, { headers: as(OWNER_B) })).status === 404);
ok("other business cannot reply → 404", (await req(`/api/conversations/${conv}/messages`, { method: "POST", headers: as(OWNER_B), body: JSON.stringify({ text: "x" }) })).status === 404);
ok("other business inbox does not list it", !(await (await req("/api/conversations", { headers: as(OWNER_B) })).json()).conversations.some((c) => c.id === conv));
ok("accountant has no inbox access → 403", (await req("/api/conversations", { headers: as(ACCT_A) })).status === 403);
ok("same visitor token in another workspace sees nothing", (await (await req(`/api/widget/thread?widgetKey=${KEY_B}&token=${token}`)).json()).messages.length === 0);

let limited = false;
for (let i = 0; i < 20; i++) {
  const r = await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "r", text: "Do you deliver to Cairo?" }) });
  if (r.status === 429) { limited = true; break; }
}
ok("rate limiting kicks in", limited);

for (const p of ["/ar", "/en", "/ar/login", "/en/try", "/widget/" + KEY_A + "?lang=en"]) ok(`page ${p} renders`, (await fetch(BASE + p)).status === 200);
ok("dashboard redirects to login when signed out", (await fetch(BASE + "/ar/app", { redirect: "manual" })).status === 307);
ok("dashboard renders for signed-in owner", (await fetch(BASE + "/en/app/inbox", { headers: as(OWNER_A) })).status === 200);

// ---------- Stage 2 ----------
const fd = new FormData();
fd.append("file", new Blob(["Corporate gifting boxes start at EGP 1,500 for 10 boxes."], { type: "text/plain" }), "Corporate gifts.txt");
const up = await fetch(BASE + "/api/knowledge", { method: "POST", body: fd, headers: as(OWNER_A) });
const upj = await up.json();
ok("owner uploads a document (waits for approval)", up.status === 201 && upj.document.status === "ready" && upj.document.approved === false, JSON.stringify(upj));
const before = await (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "k1", text: "Do you have corporate gifting boxes?" }) })).json();
ok("unapproved document is not used", /rather not guess/.test(before.messages?.[1]?.body ?? ""));
ok("owner approves it", (await req(`/api/knowledge/${upj.document.id}`, { method: "PATCH", headers: as(OWNER_A), body: JSON.stringify({ approved: true }) })).status === 200);
const after = await (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "k2", text: "Do you have corporate gifting boxes?" }) })).json();
ok("approved document answers customers", /1,500/.test(after.messages?.[1]?.body ?? ""), JSON.stringify(after.messages?.[1]));
const fd2 = new FormData(); fd2.append("file", new Blob(["x"], { type: "text/plain" }), "a.txt");
ok("agent cannot upload → 403", (await fetch(BASE + "/api/knowledge", { method: "POST", body: fd2, headers: as(AGENT_A) })).status === 403);
const fd3 = new FormData(); fd3.append("file", new Blob(["MZ"], { type: "application/octet-stream" }), "tool.exe");
ok("unsupported file → 400", (await fetch(BASE + "/api/knowledge", { method: "POST", body: fd3, headers: as(OWNER_A) })).status === 400);
ok("other business cannot delete it → 404", (await req(`/api/knowledge/${upj.document.id}`, { method: "DELETE", headers: as(OWNER_B) })).status === 404);

const st = await (await req("/api/cs/settings", { headers: as(OWNER_A) })).json();
const put = await req("/api/cs/settings", { method: "PUT", headers: as(OWNER_A), body: JSON.stringify({ ...st.settings, agentName: "Salma" }) });
ok("owner saves agent settings", put.status === 200 && (await put.json()).settings.agentName === "Salma");
ok("invalid settings → 400", (await req("/api/cs/settings", { method: "PUT", headers: as(OWNER_A), body: JSON.stringify({ ...st.settings, languages: [] }) })).status === 400);
ok("agent cannot change settings → 403", (await req("/api/cs/settings", { method: "PUT", headers: as(AGENT_A), body: JSON.stringify(st.settings) })).status === 403);
const thr = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${token}z`)).json();
ok("widget shows the new agent name", thr.agentName === "Salma");

const chs = await (await req("/api/integrations", { headers: as(OWNER_A) })).json();
ok("channels list shows real status", chs.channels.find((c) => c.channel === "web").status === "live" && chs.channels.find((c) => c.channel === "whatsapp").status === "not_connected");
ok("channels list never includes secrets", !JSON.stringify(chs).includes("secret"));
ok("agent cannot connect WhatsApp → 403", (await req("/api/integrations/whatsapp", { method: "PUT", headers: as(AGENT_A), body: JSON.stringify({ phoneNumberId: "1234567", wabaId: "1234567", accessToken: "x".repeat(30) }) })).status === 403);
ok("invalid WhatsApp details → 400", (await req("/api/integrations/whatsapp", { method: "PUT", headers: as(OWNER_A), body: JSON.stringify({ phoneNumberId: "abc", wabaId: "1", accessToken: "short" }) })).status === 400);
ok("webhook rejects a bad signature → 401", (await fetch(BASE + "/api/channels/whatsapp/webhook", { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=00" } })).status === 401);
ok("webhook verification with wrong token → 403", (await fetch(BASE + "/api/channels/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1")).status === 403);
const vf = await fetch(BASE + "/api/channels/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=e2e-verify&hub.challenge=4242");
ok("webhook verification with right token echoes the challenge", vf.status === 200 && (await vf.text()) === "4242");
const { createHmac } = await import("crypto");
const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "555" }, messages: [{ id: "m1", from: "201000000000", type: "text", text: { body: "hi" } }] } }] }] });
const sig = "sha256=" + createHmac("sha256", "e2e-secret").update(body).digest("hex");
ok("webhook accepts a signed payload (unknown number is ignored)", (await fetch(BASE + "/api/channels/whatsapp/webhook", { method: "POST", body, headers: { "x-hub-signature-256": sig } })).status === 200);
for (const p of ["/ar/app/knowledge", "/en/app/integrations", "/ar/app/customer-service"]) ok(`page ${p} renders`, (await fetch(BASE + p, { headers: as(OWNER_A) })).status === 200);

// Stage 3a: AI employees, sales and approvals
const mk = await (await req("/api/employees", { headers: as(OWNER_A) })).json();
ok("marketplace shows Sales hired for A", mk.employees.find((e) => e.kind === "sales").hired === true && mk.plan.maxAiEmployees > 0);
ok("agent cannot hire → 403", (await req("/api/employees/sales", { method: "POST", headers: as(AGENT_A) })).status === 403);
ok("business B cannot use sales before hiring → 400", (await req("/api/sales", { headers: as(OWNER_B) })).status === 400);
const lt = token + "s";
await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: lt, text: "What is your wholesale price for 20 kg of beans? My number is 01001234567" }) });
const sd = await (await req("/api/sales", { headers: as(OWNER_A) })).json();
const auto = sd.pipeline.find((l) => l.source === "web" && l.stage === "new");
ok("chat asking for wholesale price becomes a lead automatically", !!auto, JSON.stringify(sd.pipeline.map((l) => l.title)));
ok("dashboard has pipeline value and at-risk list", sd.dashboard.pipelineValue > 0 && sd.dashboard.atRisk.length >= 1);
ok("B cannot open A's lead → 404 or 400", [400, 404].includes((await req(`/api/sales/leads/${auto?.id}`, { headers: as(OWNER_B) })).status));
ok("lost without reason → 400", (await req(`/api/sales/leads/${auto?.id}/stage`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ stage: "lost" }) })).status === 400);
ok("move lead to qualified", (await req(`/api/sales/leads/${auto?.id}/stage`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ stage: "qualified" }) })).status === 200);
const qr = await req(`/api/sales/leads/${auto?.id}/quotes`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ lines: [{ description: "Beans 1 kg", quantity: 20, unitPrice: 650.5 }], validDays: 14 }) });
const qj = await qr.json();
ok("quotation created with exact total and no assumed tax", qr.status === 201 && qj.quote.total === 13010 && qj.quote.tax === 0, JSON.stringify(qj));
const sq = await (await req(`/api/sales/quotes/${qj.quote?.id}/send`, { method: "POST", headers: as(OWNER_A) })).json();
ok("quotation sent to the customer's chat", sq.quote?.status === "sent");
const lth = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${lt}`)).json();
ok("   customer sees the quotation message", lth.messages.some((m) => m.sender === "agent" && /13,010|13010/.test(m.body)));
ok("tax without a rate → 400", (await req("/api/sales/tax", { method: "PUT", headers: as(OWNER_A), body: JSON.stringify({ enabled: true, label: "VAT", rate: null }) })).status === 400);
ok("agent cannot change tax → 403", (await req("/api/sales/tax", { method: "PUT", headers: as(AGENT_A), body: JSON.stringify({ enabled: true, label: "VAT", rate: 14 }) })).status === 403);
const fu = await req(`/api/sales/leads/${auto?.id}/ai`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ action: "followup" }) });
ok("AI follow-up goes to approvals, not to the customer", fu.status === 200 || fu.status === 201);
const ap = await (await req("/api/approvals?status=pending", { headers: as(OWNER_A) })).json();
const pend = ap.approvals.find((a) => a.payload.opportunityId === auto?.id);
ok("approval is waiting", !!pend && ap.canDecide === true);
ok("agent cannot approve → 403", (await req(`/api/approvals/${pend?.id}`, { method: "POST", headers: as(AGENT_A), body: JSON.stringify({ decision: "approve" }) })).status === 403);
const beforeN = (await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${lt}`)).json()).messages.length;
ok("owner approves with edited text", (await req(`/api/approvals/${pend?.id}`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ decision: "approve", text: "Hi, just checking you got our quote. Karim" }) })).status === 200);
const afterT = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${lt}`)).json();
ok("   customer receives the approved follow-up once", afterT.messages.length === beforeN + 1 && afterT.messages.at(-1).body.includes("checking you got our quote"));
ok("deciding twice is refused", (await req(`/api/approvals/${pend?.id}`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ decision: "approve" }) })).status >= 400);
for (const p of ["/ar/app/employees", "/en/app/sales", `/ar/app/sales/${auto?.id}`, "/en/app/approvals", `/en/app/sales/quotes/${qj.quote?.id}`, "/ar/app/sales"]) ok(`page ${p.replace(/[0-9a-f-]{36}/, ":id")} renders`, (await fetch(BASE + p, { headers: as(OWNER_A) })).status === 200);
ok("B sees the hire prompt on sales page", (await (await fetch(BASE + "/en/app/sales", { headers: as(OWNER_B) })).text()).includes("isn"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
