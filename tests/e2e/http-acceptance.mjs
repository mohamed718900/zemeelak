// End-to-end check against a running server in demo mode:
//   DEMO_MODE=true npm run build && DEMO_MODE=true npx next start -p 3100
//   BASE=http://localhost:3100 node tests/e2e/http-acceptance.mjs
const BASE = process.env.BASE ?? "http://localhost:3100";
const KEY_A = "ws_baytalqahwa_demo", KEY_B = "ws_smilestudio_demo";
const OWNER_A = "00000000-0000-4000-8000-0000000000a1", AGENT_A = "00000000-0000-4000-8000-0000000000a2", ACCT_A = "00000000-0000-4000-8000-0000000000a3", OWNER_B = "00000000-0000-4000-8000-0000000000b1";
const token = "e2e" + Math.random().toString(36).slice(2).padEnd(20, "x");
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ✓", name); } else { fail++; console.log("  ✗", name, extra); } };
const as = (user) => ({ cookie: `zm_demo_user=${user}` });
const req = (path, opts = {}) => fetch(BASE + path, { ...opts, headers: { "content-type": "application/json", ...(opts.headers ?? {}) } });

const r1 = await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token, text: "Do you deliver to Jeddah?" }) });
const j1 = await r1.json();
ok("1-3 customer message accepted and saved", r1.status === 200 && j1.messages?.[0]?.sender === "customer");
ok("4-6 AI reply from knowledge base returned to chat", j1.messages?.[1]?.sender === "ai" && j1.messages[1].sources.includes("Delivery policy.pdf"), JSON.stringify(j1));
const conv = j1.conversationId;

const th = await (await req(`/api/widget/thread?widgetKey=${KEY_A}&token=${token}`)).json();
ok("widget reload shows the same conversation", th.messages.length === 2 && th.demo === true);

const list = await (await req("/api/conversations", { headers: as(OWNER_A) })).json();
ok("7 owner sees the conversation in the inbox", list.conversations.some((c) => c.id === conv));

const rep = await req(`/api/conversations/${conv}/messages`, { method: "POST", headers: as(OWNER_A), body: JSON.stringify({ text: "Hi, Faisal here. Yes, 2 to 3 days." }) });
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

const hum = await (await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "h", text: "أبغى أكلم موظف" }) })).json();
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
  const r = await req("/api/widget/messages", { method: "POST", body: JSON.stringify({ widgetKey: KEY_A, visitorToken: token + "r", text: "Do you deliver to Riyadh?" }) });
  if (r.status === 429) { limited = true; break; }
}
ok("rate limiting kicks in", limited);

for (const p of ["/ar", "/en", "/ar/login", "/en/try", "/widget/" + KEY_A + "?lang=en"]) ok(`page ${p} renders`, (await fetch(BASE + p)).status === 200);
ok("dashboard redirects to login when signed out", (await fetch(BASE + "/ar/app", { redirect: "manual" })).status === 307);
ok("dashboard renders for signed-in owner", (await fetch(BASE + "/en/app/inbox", { headers: as(OWNER_A) })).status === 200);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
