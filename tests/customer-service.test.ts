import { describe, it, expect, beforeEach } from "vitest";
import { MemoryRepo } from "@/lib/data/memory-repo";
import { DEMO } from "@/lib/data/seed";
import { MockProvider } from "@/lib/ai/mock";
import { handleCustomerMessage, getCustomerThread } from "@/lib/cs/engine";
import { listInbox, getThread, agentReply, updateConversation, contextFor } from "@/lib/cs/inbox";
import type { LLMProvider } from "@/lib/ai/provider";
import { AppError } from "@/lib/errors";

const TOKEN = "visitor_token_aaaaaaaaaaaa";
let repo: MemoryRepo;
let provider: LLMProvider;

const owner = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerA)!);
const agent = () => contextFor(repo.members.find((m) => m.userId === DEMO.agentA)!);
const accountant = () => contextFor(repo.members.find((m) => m.userId === DEMO.accountantA)!);
const otherOwner = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerB)!);

const send = (text: string, p: LLMProvider | null = provider, token = TOKEN, widgetKey = DEMO.widgetA) =>
  handleCustomerMessage({ repo, provider: p }, { widgetKey, visitorToken: token, text });

async function expectCode(p: Promise<unknown>, status: number) {
  try { await p; } catch (e) { expect(e).toBeInstanceOf(AppError); expect((e as AppError).status).toBe(status); return; }
  throw new Error(`expected error with status ${status}`);
}

beforeEach(() => { repo = new MemoryRepo(); provider = new MockProvider(); });

describe("customer service acceptance scenarios", () => {
  it("1-6: customer sends a question, it is saved, answered from the knowledge base and returned to the chat", async () => {
    const res = await send("Do you deliver to Alexandria?");
    expect(res.messages[0].sender).toBe("customer");
    expect(res.messages[1].sender).toBe("ai");
    expect(res.messages[1].body).toMatch(/Alexandria|2 to 3/);
    expect(res.messages[1].sources).toContain("Delivery policy.pdf");
    const saved = await repo.listMessages(DEMO.orgA, res.conversationId);
    expect(saved.map((m) => m.sender)).toEqual(["customer", "ai"]);
    const thread = await getCustomerThread(repo, DEMO.widgetA, TOKEN);
    expect(thread.messages).toHaveLength(2);
  });

  it("answers Arabic questions in Arabic from Arabic documents", async () => {
    const res = await send("بتوصلوا إسكندرية؟");
    expect(res.messages[1].body).toMatch(/[؀-ۿ]/);
    expect(res.messages[1].sources.join()).toMatch(/سياسة التوصيل/);
  });

  it("supports follow-up questions in the same conversation", async () => {
    const a = await send("Do you deliver to Alexandria?");
    const b = await send("What does the decaf cost?");
    expect(b.conversationId).toBe(a.conversationId);
    expect(b.messages[1].body).toMatch(/780/);
  });

  it("7: the owner sees the conversation in the inbox, with unread count", async () => {
    await send("Do you deliver to Alexandria?");
    const inbox = await listInbox(repo, owner());
    expect(inbox).toHaveLength(1);
    expect(inbox[0].unreadForAgents).toBe(1);
    expect(inbox[0].lastMessage?.sender).toBe("ai");
  });

  it("8-10: owner replies manually, assigns to an agent and marks it resolved", async () => {
    const { conversationId } = await send("Do you deliver to Alexandria?");
    const { message: msg, delivery } = await agentReply(repo, owner(), conversationId, { text: "Hi, Karim here. Yes we do." });
    expect(msg.sender).toBe("agent");
    expect(delivery.ok).toBe(true); // website chat reads it directly
    let conv = await repo.getConversation(DEMO.orgA, conversationId);
    expect(conv?.status).toBe("active_human");
    await updateConversation(repo, owner(), conversationId, { assignedTo: DEMO.agentA });
    conv = await repo.getConversation(DEMO.orgA, conversationId);
    expect(conv?.assignedTo).toBe(DEMO.agentA);
    await updateConversation(repo, agent(), conversationId, { status: "resolved" });
    conv = await repo.getConversation(DEMO.orgA, conversationId);
    expect(conv?.status).toBe("resolved");
    const thread = await getCustomerThread(repo, DEMO.widgetA, TOKEN);
    expect(thread.status).toBe("resolved"); // the customer can still read the answer
    const next = await send("Do you deliver to Mansoura?");
    expect(next.conversationId).not.toBe(conversationId); // a new message starts a new conversation
  });

  it("11-12: conversation history is stored and can be reviewed later (simulated refresh)", async () => {
    const { conversationId } = await send("Do you deliver to Alexandria?");
    await agentReply(repo, owner(), conversationId, { text: "Yes." });
    // A refresh re-reads from storage: nothing is held in the page.
    const thread = await getThread(repo, owner(), conversationId);
    expect(thread.messages.map((m) => m.sender)).toEqual(["customer", "ai", "agent"]);
    const activity = await repo.listActivity(DEMO.orgA);
    expect(activity.some((a) => a.action.includes("replied"))).toBe(true);
  });
});

describe("edge cases", () => {
  it("unknown question: says it doesn't know instead of guessing, and offers the team", async () => {
    const res = await send("Do you sell gift cards for Ramadan hampers?");
    expect(res.messages[1].body).toMatch(/rather not guess/);
    const conv = await repo.getConversation(DEMO.orgA, res.conversationId);
    expect(conv?.intent).toBe("unknown_question");
  });

  it("missing knowledge base: a business with no documents never gets an invented answer", async () => {
    repo.chunks = repo.chunks.filter((c) => c.orgId !== DEMO.orgA);
    const res = await send("Do you deliver to Alexandria?");
    expect(res.messages[1].body).toMatch(/rather not guess/);
  });

  it("model reply of [[UNKNOWN]] is turned into the honest fallback", async () => {
    const p: LLMProvider = { name: "x", complete: async () => ({ text: "[[UNKNOWN]]", inputTokens: 1, outputTokens: 1, model: "x" }) };
    const res = await send("Do you deliver to Alexandria?", p);
    expect(res.messages[1].body).toMatch(/rather not guess/);
  });

  it("AI service unavailable: customer is told, chat goes to a person", async () => {
    const res = await send("Do you deliver to Alexandria?", new MockProvider({ fail: true }));
    expect(res.handedOver).toBe(true);
    expect(res.messages[1].sender).toBe("system");
    expect(res.messages[1].body).toMatch(/unavailable/);
    expect((await repo.getConversation(DEMO.orgA, res.conversationId))?.status).toBe("waiting_human");
  });

  it("AI provider not configured: same honest handover, no fake reply", async () => {
    const res = await send("Do you deliver to Alexandria?", null);
    expect(res.messages[1].body).toMatch(/unavailable/);
  });

  it("AI timeout counts as unavailable", async () => {
    const slow: LLMProvider = { name: "slow", complete: () => new Promise((r) => setTimeout(() => r({ text: "late", inputTokens: 0, outputTokens: 0, model: "s" }), 500)) };
    const res = await handleCustomerMessage({ repo, provider: slow, timeoutMs: 50 }, { widgetKey: DEMO.widgetA, visitorToken: TOKEN, text: "Do you deliver to Alexandria?" });
    expect(res.messages[1].sender).toBe("system");
    expect(res.handedOver).toBe(true);
  });

  it("invalid input is rejected with a clear error", async () => {
    await expectCode(send(""), 400);
    await expectCode(send("   "), 400);
    await expectCode(send("x".repeat(2001)), 400);
    await expectCode(handleCustomerMessage({ repo, provider }, { widgetKey: DEMO.widgetA, visitorToken: "short", text: "hi" }), 400);
    await expectCode(handleCustomerMessage({ repo, provider }, { widgetKey: "not a key", visitorToken: TOKEN, text: "hi" }), 400);
    await expectCode(handleCustomerMessage({ repo, provider }, { widgetKey: DEMO.widgetA, visitorToken: TOKEN, text: 42 }), 400);
  });

  it("unknown workspace returns 404", async () => {
    await expectCode(send("hi", provider, TOKEN, "ws_does_not_exist"), 404);
  });

  it("human escalation on request, with a reference number, and the AI stays quiet afterwards", async () => {
    const res = await send("Can I talk to a person please");
    expect(res.handedOver).toBe(true);
    expect(res.messages[1].body).toMatch(/Ref CS-[0-9A-F]{6}/);
    const after = await send("Do you deliver to Alexandria?");
    expect(after.messages.filter((m) => m.sender === "ai")).toHaveLength(0);
  });

  it("Arabic request for a person also escalates", async () => {
    const res = await send("عايز أكلم حد من الموظفين");
    expect(res.handedOver).toBe(true);
    expect(res.messages[1].body).toMatch(/المرجع/);
  });

  it("complaints match escalation rules and become high priority", async () => {
    const res = await send("The bag I received is the wrong grind");
    expect(res.handedOver).toBe(true);
    expect((await repo.getConversation(DEMO.orgA, res.conversationId))?.priority).toBe("high");
  });

  it("handover words match whole words only, in English and Arabic", async () => {
    expect((await send("Do you sell chocolate?")).handedOver).toBe(false); // "late" is inside "chocolate"
    expect((await send("My order arrived late", undefined, "visitor_token_late_aaaaaaa")).handedOver).toBe(true);
    expect((await send("الطلب وصل والشكوى عندي إن البن غلط", undefined, "visitor_token_ar_aaaaaaaaa")).handedOver).toBe(true);
  });

  it("captures lead details from the message", async () => {
    const res = await send("My email is omar.saleh@example.com, do you sell decaf?");
    const conv = await repo.getConversation(DEMO.orgA, res.conversationId);
    const cust = await repo.getCustomer(DEMO.orgA, conv!.customerId);
    expect(cust?.email).toBe("omar.saleh@example.com");
  });
});

describe("tenant isolation and permissions", () => {
  it("different business accounts never see each other's conversations or knowledge", async () => {
    const a = await send("Do you deliver to Alexandria?");
    const b = await send("How much is teeth cleaning?", provider, "visitor_token_bbbbbbbbbbbb", DEMO.widgetB);
    expect(b.messages[1].body).toMatch(/1,200/);
    expect(b.messages[1].body).not.toMatch(/Alexandria/);
    expect((await listInbox(repo, owner())).map((c) => c.id)).toEqual([a.conversationId]);
    expect((await listInbox(repo, otherOwner())).map((c) => c.id)).toEqual([b.conversationId]);
  });

  it("the same visitor token in another workspace is a different customer", async () => {
    await send("Do you deliver to Alexandria?");
    const thread = await getCustomerThread(repo, DEMO.widgetB, TOKEN);
    expect(thread.messages).toHaveLength(0);
  });

  it("an owner of business B cannot read, reply to or change a conversation of business A", async () => {
    const { conversationId } = await send("Do you deliver to Alexandria?");
    await expectCode(getThread(repo, otherOwner(), conversationId), 404);
    await expectCode(agentReply(repo, otherOwner(), conversationId, { text: "hi" }), 404);
    await expectCode(updateConversation(repo, otherOwner(), conversationId, { status: "resolved" }), 404);
  });

  it("roles without inbox permission are refused", async () => {
    const { conversationId } = await send("Do you deliver to Alexandria?");
    await expectCode(listInbox(repo, accountant()), 403);
    await expectCode(agentReply(repo, accountant(), conversationId, { text: "hi" }), 403);
    await expectCode(updateConversation(repo, agent(), conversationId, { assignedTo: DEMO.ownerA }), 403); // agents can't reassign
  });

  it("cannot assign a conversation to someone from another business", async () => {
    const { conversationId } = await send("Do you deliver to Alexandria?");
    await expectCode(updateConversation(repo, owner(), conversationId, { assignedTo: DEMO.ownerB }), 400);
  });
});
