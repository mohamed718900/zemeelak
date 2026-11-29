import { describe, it, expect, beforeEach } from "vitest";
import { MemoryRepo } from "@/lib/data/memory-repo";
import { DEMO } from "@/lib/data/seed";
import { MockProvider } from "@/lib/ai/mock";
import type { LLMProvider } from "@/lib/ai/provider";
import { contextFor } from "@/lib/cs/inbox";
import { handleCustomerMessage } from "@/lib/cs/engine";
import { hire, release, marketplace } from "@/lib/employees/service";
import { captureLead, scoreLead, pipeline, dashboard, leadDetail, createLead, moveStage, addNote, aiScore, draftFollowUp, createQuote, sendQuote, setQuoteOutcome, saveTax, setTarget, atRisk, updateLead } from "@/lib/sales/service";
import { computeQuote } from "@/lib/sales/money";
import { decide, listApprovals } from "@/lib/approvals/service";
import { AppError } from "@/lib/errors";

let repo: MemoryRepo;
const owner = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerA)!);
const agent = () => contextFor(repo.members.find((m) => m.userId === DEMO.agentA)!);
const accountant = () => contextFor(repo.members.find((m) => m.userId === DEMO.accountantA)!);
const ownerB = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerB)!);
const chat = (text: string, token = "visitor_sales_aaaaaaaaaaaa", widgetKey = DEMO.widgetA) =>
  handleCustomerMessage({ repo, provider: new MockProvider(), onCustomerMessage: async (o, c) => { await captureLead(repo, o, c); } }, { widgetKey, visitorToken: token, text });
const fake = (text: string): LLMProvider => ({ name: "fake", complete: async () => ({ text, inputTokens: 1, outputTokens: 1, model: "fake" }) });

async function expectStatus(p: Promise<unknown>, status: number, msg?: RegExp) {
  try { await p; } catch (e) {
    expect(e).toBeInstanceOf(AppError); expect((e as AppError).status).toBe(status);
    if (msg) expect((e as Error).message).toMatch(msg);
    return;
  }
  throw new Error("expected an error");
}

beforeEach(() => { repo = new MemoryRepo(); });

describe("hiring AI employees", () => {
  it("lists what's hired, available and coming, with the plan limit", async () => {
    const m = await marketplace(repo, owner());
    expect(m.plan.maxAiEmployees).toBe(4);
    expect(m.hiredCount).toBe(2);
    expect(m.employees.find((e) => e.kind === "sales")).toMatchObject({ hired: true, available: true });
    expect(m.employees.find((e) => e.kind === "accountant")).toMatchObject({ hired: false, available: false });
  });

  it("enforces the plan limit and refuses employees that aren't built yet", async () => {
    await expectStatus(hire(repo, ownerB(), "sales"), 400, /Starter plan includes 1 AI employee/);
    await expectStatus(hire(repo, owner(), "accountant"), 400, /isn't available yet/);
    await expectStatus(hire(repo, owner(), "pilot"), 400, /Unknown/);
  });

  it("only the owner can hire or release, and releasing switches the module off", async () => {
    await expectStatus(hire(repo, agent(), "sales"), 403);
    await release(repo, owner(), "sales");
    await expectStatus(pipeline(repo, owner()), 400, /Hire the Sales Manager/);
    await hire(repo, owner(), "sales");
    expect((await pipeline(repo, owner())).length).toBeGreaterThan(0);
    expect(repo.audits.map((a) => a.action)).toEqual(expect.arrayContaining(["ai_employee.released", "ai_employee.hired"]));
  });
});

describe("leads from customer chats", () => {
  it("a price question opens a scored lead linked to the chat; a plain question doesn't", async () => {
    await chat("What time do you open on Friday?", "visitor_plain_aaaaaaaaaaa");
    const before = repo.opportunities.length;
    const res = await chat("How much is the decaf? I need 10 kg for my cafe");
    const opp = repo.opportunities.find((o) => o.conversationId === res.conversationId)!;
    expect(repo.opportunities.length).toBe(before + 1);
    expect(opp.title).toMatch(/enquiry/);
    expect(opp.score).toBeGreaterThanOrEqual(45);
    expect(opp.scoreReason).toMatch(/quantities/);
    expect(opp.source).toBe("web");
  });

  it("follow-up messages refresh the same lead instead of creating duplicates", async () => {
    await chat("How much is the Guji?");
    await chat("My number is 01001234567");
    expect(repo.opportunities.filter((o) => o.conversationId).length).toBe(1);
    const opp = repo.opportunities.find((o) => o.conversationId)!;
    expect(opp.scoreReason).toMatch(/phone/);
  });

  it("no leads are created when the Sales Manager isn't hired", async () => {
    await release(repo, owner(), "sales");
    await chat("How much is the decaf?");
    expect(repo.opportunities.some((o) => o.conversationId)).toBe(false);
  });

  it("scores are explainable and capped", () => {
    expect(scoreLead({ intent: "wholesale", hasPhone: true, hasEmail: true, customerMessages: 5, mentionsQuantity: true }).score).toBe(90);
    expect(scoreLead({ intent: "wholesale", hasPhone: true, hasEmail: true, customerMessages: 5, mentionsQuantity: true }).reason).toMatch(/wholesale.*phone.*email.*several.*quantities/);
    expect(scoreLead({ intent: null, hasPhone: false, hasEmail: false, customerMessages: 1, mentionsQuantity: false })).toEqual({ score: 15, reason: "New enquiry with little detail yet." });
  });
});

describe("pipeline", () => {
  it("creates a manual lead, moves it through stages and records every step", async () => {
    const lead = await createLead(repo, owner(), { name: "Garden City Hotel", phone: "+201011112222", title: "Breakfast coffee contract", value: 60000 });
    await moveStage(repo, owner(), lead.id, { stage: "qualified" });
    await addNote(repo, owner(), lead.id, { text: "They want samples next week." });
    await expectStatus(moveStage(repo, owner(), lead.id, { stage: "lost" }), 400, /Say why/);
    await moveStage(repo, owner(), lead.id, { stage: "won" });
    const d = await leadDetail(repo, owner(), lead.id);
    expect(d.opportunity.stage).toBe("won");
    expect(d.opportunity.closedAt).toBeTruthy();
    expect(d.activities.map((a) => a.kind)).toEqual(["system", "stage", "note", "stage"]);
  });

  it("validates input and permissions, and keeps businesses apart", async () => {
    await expectStatus(createLead(repo, owner(), { name: "", title: "x" }), 400, /name is required/);
    await expectStatus(createLead(repo, owner(), { name: "A", title: "B", value: -5 }), 400, /negative/);
    await expectStatus(createLead(repo, agent(), { name: "A", title: "B" }), 403);
    await expectStatus(pipeline(repo, accountant()), 403);
    const someLead = repo.opportunities.find((o) => o.orgId === DEMO.orgA)!;
    await expectStatus(updateLead(repo, owner(), someLead.id, { ownerId: DEMO.ownerB }), 400, /isn't in your team/);
    await hire(repo, ownerB(), "sales").catch(() => {}); // starter plan: can't hire
    repo.subscriptions[DEMO.orgB] = "professional";
    await hire(repo, ownerB(), "sales");
    await expectStatus(leadDetail(repo, ownerB(), someLead.id), 404);
    expect((await pipeline(repo, ownerB())).length).toBe(0);
  });

  it("flags deals going quiet and builds the dashboard from real numbers", async () => {
    const risky = atRisk(repo.opportunities.filter((o) => o.orgId === DEMO.orgA));
    expect(risky.map((o) => o.title)).toEqual(["Office coffee subscription"]); // quote sent 9 days ago
    await setTarget(repo, owner(), { amount: 100000 });
    const d = await dashboard(repo, owner());
    expect(d.pipelineValue).toBe(38000 + 12000 + 52000);
    expect(d.wonValue).toBe(9000);
    expect(d.targetProgress).toBe(9);
    expect(d.atRisk).toHaveLength(1);
    expect(d.due.length).toBeGreaterThanOrEqual(3);
  });
});

describe("AI help with approval", () => {
  it("AI scoring uses the model's JSON and rejects nonsense", async () => {
    const lead = repo.opportunities.find((o) => o.orgId === DEMO.orgA)!;
    const r = await aiScore(repo, fake('{"score": 88, "reason": "Asked for monthly volume and a quote."}'), owner(), lead.id);
    expect(r.score).toBe(88);
    await expectStatus(aiScore(repo, fake("I think it's good"), owner(), lead.id), 400, /usable score/);
    await expectStatus(aiScore(repo, null, owner(), lead.id), 503, /AI isn't connected/);
  });

  it("a drafted follow-up waits for approval, then is sent to the customer's chat", async () => {
    const res = await chat("How much is the house blend for 5 kg?");
    const opp = repo.opportunities.find((o) => o.conversationId === res.conversationId)!;
    const approval = await draftFollowUp(repo, fake("Hi! Just checking if you'd like a quote for 5 kg of house blend."), owner(), opp.id);
    expect(approval.status).toBe("pending");
    expect((await repo.listMessages(DEMO.orgA, res.conversationId)).some((m) => m.body.includes("Just checking"))).toBe(false); // nothing sent yet
    const { approvals } = await listApprovals(repo, owner(), "pending");
    expect(approvals).toHaveLength(1);

    await expectStatus(decide(repo, agent(), approval.id, { decision: "approve" }), 403);
    const out = await decide(repo, owner(), approval.id, { decision: "approve", text: "Hi! Would you like a quote for 5 kg of our house blend?" });
    expect(out.approval.status).toBe("approved");
    const msgs = await repo.listMessages(DEMO.orgA, res.conversationId);
    expect(msgs.at(-1)).toMatchObject({ sender: "agent", body: "Hi! Would you like a quote for 5 kg of our house blend?" });
    await expectStatus(decide(repo, owner(), approval.id, { decision: "reject" }), 400, /already decided/);
  });

  it("rejecting sends nothing; leads without a chat can't get a drafted message", async () => {
    const res = await chat("How much is the Guji?");
    const opp = repo.opportunities.find((o) => o.conversationId === res.conversationId)!;
    const a = await draftFollowUp(repo, fake("Hello!"), owner(), opp.id);
    const count = (await repo.listMessages(DEMO.orgA, res.conversationId)).length;
    await decide(repo, owner(), a.id, { decision: "reject" });
    expect((await repo.listMessages(DEMO.orgA, res.conversationId)).length).toBe(count);
    const manual = repo.opportunities.find((o) => !o.conversationId && o.orgId === DEMO.orgA)!;
    await expectStatus(draftFollowUp(repo, fake("x"), owner(), manual.id), 400, /didn't come from a chat/);
  });
});

describe("quotations", () => {
  it("calculates totals exactly, with no tax until tax is configured", () => {
    const lines = [{ description: "Guji 250g", quantity: 3, unitPrice: 850 }, { description: "Cold brew 1L", quantity: 2.5, unitPrice: 99.99 }];
    expect(computeQuote(lines, { orgId: "x", enabled: false, label: "VAT", rate: null })).toMatchObject({ subtotal: 2799.98, tax: 0, total: 2799.98, taxRate: null });
    expect(computeQuote(lines, { orgId: "x", enabled: true, label: "VAT", rate: 14 })).toMatchObject({ subtotal: 2799.98, tax: 392, total: 3191.98, taxRate: 14 });
    expect(computeQuote([{ description: "a", quantity: 3, unitPrice: 0.1 }], { orgId: "x", enabled: false, label: "VAT", rate: null }).total).toBe(0.3);
  });

  it("tax can only be switched on with a rate, by someone allowed to manage billing", async () => {
    await expectStatus(saveTax(repo, owner(), { enabled: true, label: "VAT" }), 400, /rate/);
    await expectStatus(saveTax(repo, agent(), { enabled: true, label: "VAT", rate: 14 }), 403);
    const t = await saveTax(repo, owner(), { enabled: true, label: "VAT", rate: 14 });
    expect(t.rate).toBe(14);
    expect(repo.audits.at(-1)?.action).toBe("tax_settings.updated");
  });

  it("creates, numbers and sends a quotation to the customer's chat, then marks the deal won when accepted", async () => {
    await saveTax(repo, owner(), { enabled: true, label: "VAT", rate: 14 });
    const res = await chat("How much for 10 kg of house blend?");
    const opp = repo.opportunities.find((o) => o.conversationId === res.conversationId)!;
    const q1 = await createQuote(repo, owner(), opp.id, { lines: [{ description: "House blend 1kg", quantity: 10, unitPrice: 1900 }] });
    expect(q1).toMatchObject({ number: "Q-0001", subtotal: 19000, tax: 2660, total: 21660, status: "draft" });
    expect((await repo.getOpportunity(DEMO.orgA, opp.id))?.value).toBe(21660);
    const sent = await sendQuote(repo, owner(), q1.id);
    expect(sent.delivery.ok).toBe(true);
    expect((await repo.getOpportunity(DEMO.orgA, opp.id))?.stage).toBe("quote_sent");
    expect((await repo.listMessages(DEMO.orgA, res.conversationId)).at(-1)?.body).toMatch(/Q-0001[\s\S]*21,660/);
    const q2 = await createQuote(repo, owner(), opp.id, { lines: [{ description: "Grinder", quantity: 1, unitPrice: 5000 }] });
    expect(q2.number).toBe("Q-0002");
    await setQuoteOutcome(repo, owner(), q2.id, { status: "accepted" });
    expect((await repo.getOpportunity(DEMO.orgA, opp.id))).toMatchObject({ stage: "won", value: 5700 });
  });

  it("rejects bad quotation lines", async () => {
    const opp = repo.opportunities.find((o) => o.orgId === DEMO.orgA)!;
    await expectStatus(createQuote(repo, owner(), opp.id, { lines: [] }), 400, /at least one line/);
    await expectStatus(createQuote(repo, owner(), opp.id, { lines: [{ description: "x", quantity: 0, unitPrice: 5 }] }), 400, /more than zero/);
    await expectStatus(createQuote(repo, agent(), opp.id, { lines: [{ description: "x", quantity: 1, unitPrice: 5 }] }), 403);
  });
});

describe("tax rate is never assumed", () => {
  it("refuses to switch tax on with an empty rate", async () => {
    repo = new MemoryRepo();
    await expect(saveTax(repo, owner(), { enabled: true, label: "VAT", rate: null })).rejects.toThrow();
    await expect(saveTax(repo, owner(), { enabled: true, label: "VAT", rate: "" })).rejects.toThrow();
    expect((await saveTax(repo, owner(), { enabled: true, label: "VAT", rate: "14" })).rate).toBe(14);
  });
});

describe("stage history", () => {
  it("records the stage it came from", async () => {
    repo = new MemoryRepo();
    const ctx = owner();
    const lead = (await pipeline(repo, ctx)).find((l) => l.stage === "qualified")!;
    await moveStage(repo, ctx, lead.id, { stage: "negotiation" });
    const acts = await repo.listOpportunityActivities(ctx.orgId, lead.id);
    expect(acts.some((a) => a.body.includes("from qualified to negotiation"))).toBe(true);
  });
});
