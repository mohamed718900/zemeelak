import { randomUUID } from "crypto";
import { z } from "zod";
import type { Repo } from "../data/repo";
import type { Opportunity, OpportunityStage } from "../data/types";
import { STAGES } from "../data/types";
import type { LLMProvider } from "../ai/provider";
import { withTimeout } from "../ai/provider";
import { requirePermission, type AuthContext } from "../cs/inbox";
import { parse, uuid, messageText } from "../cs/validate";
import { classifyIntent, refFor } from "../cs/engine";
import { detectLanguage } from "../cs/text";
import { NotFoundError, SetupError, ValidationError } from "../errors";
import { deliver } from "../channels/service";
import type { Fetch } from "../channels/whatsapp";
import { isHired } from "../employees/service";
import { computeQuote, formatEGP } from "./money";

const DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
export const isOpen = (o: Opportunity) => o.stage !== "won" && o.stage !== "lost";

// ---------- Lead scoring (deterministic, explainable) ----------
export function scoreLead(s: { intent: string | null; hasPhone: boolean; hasEmail: boolean; customerMessages: number; mentionsQuantity: boolean }) {
  let score = 15;
  const why: string[] = [];
  if (s.intent === "wholesale") { score += 30; why.push("asked about wholesale or bulk"); }
  else if (s.intent === "pricing") { score += 20; why.push("asked about prices"); }
  else if (s.intent === "order_status" || s.intent === "delivery") { score += 10; why.push("asked about ordering or delivery"); }
  if (s.hasPhone) { score += 15; why.push("shared a phone number"); }
  if (s.hasEmail) { score += 10; why.push("shared an email"); }
  if (s.customerMessages >= 3) { score += 10; why.push("sent several messages"); }
  if (s.mentionsQuantity) { score += 10; why.push("mentioned quantities"); }
  return { score: Math.min(score, 95), reason: why.length ? `Customer ${why.join(", ")}.` : "New enquiry with little detail yet." };
}

const QTY = /\b\d+(\.\d+)?\s?(kg|kilo|pcs|pieces|boxes|units|bags|liters?|l)\b|\d+\s?(كيلو|كجم|قطعة|قطع|علبة|علب|شنطة|لتر)/i;

/**
 * Called after every customer message. If the Sales Manager is hired and the
 * chat looks like a sales enquiry, it opens (or refreshes) a lead.
 */
export async function captureLead(repo: Repo, orgId: string, conversationId: string) {
  if (!(await isHired(repo, orgId, "sales"))) return null;
  const conv = await repo.getConversation(orgId, conversationId);
  if (!conv) return null;
  const customer = await repo.getCustomer(orgId, conv.customerId);
  if (!customer) return null;
  const msgs = (await repo.listMessages(orgId, conv.id)).filter((m) => m.sender === "customer");
  // Strongest buying signal across the whole chat, not just the last message.
  const seen = new Set(msgs.map((m) => classifyIntent(m.body)));
  const intent = (["wholesale", "pricing", "order_status", "delivery"] as const).find((i) => seen.has(i)) ?? conv.intent;
  const hasContact = !!(customer.phone || customer.email);
  const salesIntent = intent === "pricing" || intent === "wholesale";
  const scored = scoreLead({ intent, hasPhone: !!customer.phone, hasEmail: !!customer.email, customerMessages: msgs.length, mentionsQuantity: msgs.some((m) => QTY.test(m.body)) });

  const open = await repo.findOpenOpportunityForCustomer(orgId, customer.id);
  if (open) {
    if (scored.score > open.score && !open.scoreReason?.startsWith("AI:")) await repo.updateOpportunity(orgId, open.id, { score: scored.score, scoreReason: scored.reason, lastActivityAt: new Date().toISOString() });
    return open;
  }
  if (!salesIntent && !hasContact) return null;

  const who = customer.name ?? customer.phone ?? customer.email ?? refFor(conv.id);
  const title = `${intent === "wholesale" ? "Wholesale enquiry" : intent === "pricing" ? "Price enquiry" : "New enquiry"} · ${who}`;
  const opp = await repo.createOpportunity(orgId, {
    customerId: customer.id, conversationId: conv.id, title, source: conv.channel === "whatsapp" ? "whatsapp" : "web",
    score: scored.score, scoreReason: scored.reason, nextAction: "Follow up", nextActionAt: addDays(1),
  });
  await repo.addOpportunityActivity(orgId, { opportunityId: opp.id, kind: "system", authorType: "ai", authorId: null, body: `Lead created from ${conv.channel === "whatsapp" ? "WhatsApp" : "website chat"} (${refFor(conv.id)}). ${scored.reason}` });
  await repo.logActivity(orgId, { actor: "Sales Manager", actorType: "ai", action: `Created lead "${title}" (score ${scored.score})`, targetType: "opportunity", targetId: opp.id });
  return opp;
}

// ---------- Reading ----------
async function requireSales(repo: Repo, ctx: AuthContext) {
  requirePermission(ctx, "sales.read");
  if (!(await isHired(repo, ctx.orgId, "sales"))) throw new ValidationError("Hire the Sales Manager from AI Employees to use sales.");
}

async function loadOpp(repo: Repo, ctx: AuthContext, id: string) {
  parse(uuid, id);
  const o = await repo.getOpportunity(ctx.orgId, id);
  if (!o) throw new NotFoundError("Lead not found");
  return o;
}

export function atRisk(list: Opportunity[], now = Date.now()) {
  return list.filter((o) => isOpen(o) && (now - Date.parse(o.lastActivityAt) > 7 * DAY || (o.stage === "quote_sent" && now - Date.parse(o.lastActivityAt) > 5 * DAY)));
}

export async function pipeline(repo: Repo, ctx: AuthContext) {
  await requireSales(repo, ctx);
  const opps = await repo.listOpportunities(ctx.orgId);
  const customers = await Promise.all(opps.map((o) => repo.getCustomer(ctx.orgId, o.customerId)));
  const risky = new Set(atRisk(opps).map((o) => o.id));
  return opps.map((o, i) => ({ ...o, customerName: customers[i]?.name ?? customers[i]?.phone ?? customers[i]?.email ?? null, atRisk: risky.has(o.id) }));
}

export async function dashboard(repo: Repo, ctx: AuthContext, now = new Date()) {
  await requireSales(repo, ctx);
  const opps = await repo.listOpportunities(ctx.orgId);
  const month = `${now.toISOString().slice(0, 7)}-01`;
  const inMonth = (iso: string | null) => !!iso && iso.slice(0, 7) === month.slice(0, 7);
  const won = opps.filter((o) => o.stage === "won" && inMonth(o.closedAt));
  const closed90 = opps.filter((o) => !isOpen(o) && o.closedAt && now.getTime() - Date.parse(o.closedAt) <= 90 * DAY);
  const wonValue = won.reduce((a, o) => a + o.value, 0);
  const target = await repo.getSalesTarget(ctx.orgId, month);
  return {
    month,
    pipelineValue: opps.filter(isOpen).reduce((a, o) => a + o.value, 0),
    openCount: opps.filter(isOpen).length,
    wonValue, wonCount: won.length,
    conversion: closed90.length ? Math.round((closed90.filter((o) => o.stage === "won").length / closed90.length) * 100) : null,
    newLeads: opps.filter((o) => inMonth(o.createdAt)).length,
    target, targetProgress: target ? Math.min(100, Math.round((wonValue / target) * 100)) : null,
    due: opps.filter((o) => isOpen(o) && o.nextActionAt && o.nextActionAt <= today()).map((o) => ({ id: o.id, title: o.title, nextAction: o.nextAction, nextActionAt: o.nextActionAt })),
    atRisk: atRisk(opps).map((o) => ({ id: o.id, title: o.title, value: o.value, stage: o.stage, lastActivityAt: o.lastActivityAt })),
  };
}

export async function leadDetail(repo: Repo, ctx: AuthContext, id: string) {
  await requireSales(repo, ctx);
  const o = await loadOpp(repo, ctx, id);
  const [customer, activities, quotes, members] = await Promise.all([
    repo.getCustomer(ctx.orgId, o.customerId), repo.listOpportunityActivities(ctx.orgId, o.id), repo.listQuotes(ctx.orgId, o.id), repo.listMembers(ctx.orgId),
  ]);
  const messages = o.conversationId && ctx.permissions.includes("inbox.read") ? (await repo.listMessages(ctx.orgId, o.conversationId, 20)) : [];
  return { opportunity: o, customer, activities, quotes, messages, members: members.map((m) => ({ userId: m.userId, displayName: m.displayName })), atRisk: atRisk([o]).length > 0 };
}

// ---------- Changing ----------
const money = z.coerce.number().min(0, "Value can't be negative").max(1_000_000_000);
const newLeadSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/, "Phone number looks wrong").optional().or(z.literal("")),
  email: z.string().trim().email("Email looks wrong").max(200).optional().or(z.literal("")),
  title: z.string().trim().min(1, "Describe the deal").max(200),
  value: money.optional(),
});

export async function createLead(repo: Repo, ctx: AuthContext, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const d = parse(newLeadSchema, body);
  const customer = await repo.createCustomer(ctx.orgId, { visitorToken: `manual_${randomUUID().replace(/-/g, "")}`, name: d.name, phone: d.phone || null, email: d.email || null });
  const opp = await repo.createOpportunity(ctx.orgId, { customerId: customer.id, title: d.title, value: d.value ?? 0, source: "manual", ownerId: ctx.userId, score: 50, scoreReason: "Added by a team member.", nextAction: "Follow up", nextActionAt: addDays(1) });
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: opp.id, kind: "system", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} added this lead.` });
  return opp;
}

const updateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  value: money.optional(),
  ownerId: z.union([uuid, z.null()]).optional(),
  nextAction: z.union([z.string().trim().max(200), z.null()]).optional(),
  nextActionAt: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"), z.null()]).optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update");

export async function updateLead(repo: Repo, ctx: AuthContext, id: string, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const patch = parse(updateSchema, body);
  await loadOpp(repo, ctx, id);
  if (patch.ownerId) {
    const m = await repo.getMember(patch.ownerId);
    if (!m || m.orgId !== ctx.orgId) throw new ValidationError("That person isn't in your team");
  }
  return repo.updateOpportunity(ctx.orgId, id, patch);
}

const stageSchema = z.object({ stage: z.enum(STAGES as [OpportunityStage, ...OpportunityStage[]]), lostReason: z.string().trim().max(300).optional() });

export async function moveStage(repo: Repo, ctx: AuthContext, id: string, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const { stage, lostReason } = parse(stageSchema, body);
  const o = await loadOpp(repo, ctx, id);
  if (stage === o.stage) return o;
  const from = o.stage;
  if (stage === "lost" && !lostReason) throw new ValidationError("Say why the deal was lost. It helps the Sales Manager spot patterns.");
  const closing = stage === "won" || stage === "lost";
  const updated = await repo.updateOpportunity(ctx.orgId, id, {
    stage, lostReason: stage === "lost" ? lostReason! : null, closedAt: closing ? new Date().toISOString() : null,
    nextAction: closing ? null : o.nextAction, nextActionAt: closing ? null : o.nextActionAt,
  });
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: id, kind: "stage", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} moved this from ${from.replace("_", " ")} to ${stage.replace("_", " ")}${lostReason ? `: ${lostReason}` : ""}.` });
  if (stage === "won") await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} won "${o.title}" (${formatEGP(o.value)})`, targetType: "opportunity", targetId: id });
  return updated;
}

export async function addNote(repo: Repo, ctx: AuthContext, id: string, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const { text } = parse(z.object({ text: messageText }), body);
  await loadOpp(repo, ctx, id);
  return repo.addOpportunityActivity(ctx.orgId, { opportunityId: id, kind: "note", authorType: "user", authorId: ctx.userId, body: text });
}

// ---------- AI help ----------
async function transcript(repo: Repo, ctx: AuthContext, o: Opportunity) {
  const msgs = o.conversationId ? await repo.listMessages(ctx.orgId, o.conversationId, 30) : [];
  const acts = await repo.listOpportunityActivities(ctx.orgId, o.id);
  const chat = msgs.map((m) => `${m.sender === "customer" ? "Customer" : m.sender === "agent" ? "Staff" : m.sender === "ai" ? "Assistant" : "System"}: ${m.body}`).join("\n");
  const notes = acts.filter((a) => a.kind === "note").map((a) => `Note: ${a.body}`).join("\n");
  return { chat, notes, lang: msgs.some((m) => m.sender === "customer" && /[؀-ۿ]/.test(m.body)) ? "ar" as const : "en" as const };
}

function needAI(p: LLMProvider | null): LLMProvider {
  if (!p) throw new SetupError("AI isn't connected yet. Add the ANTHROPIC_API_KEY setting to use this.");
  return p;
}

export async function aiScore(repo: Repo, provider: LLMProvider | null, ctx: AuthContext, id: string) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const p = needAI(provider);
  const o = await loadOpp(repo, ctx, id);
  const t = await transcript(repo, ctx, o);
  const res = await withTimeout(p.complete({
    system: "You qualify sales leads for a small business in Egypt. Reply ONLY with JSON: {\"score\": <0-100>, \"reason\": \"<one short sentence in English>\"}. Score buying intent, budget signals and urgency. Base it only on the conversation and notes given.",
    messages: [{ role: "user", content: `Deal: ${o.title}\nValue: ${o.value} EGP\nStage: ${o.stage}\n\nConversation:\n${t.chat || "(none)"}\n\n${t.notes}` }],
    maxTokens: 200,
  }), 20000);
  const m = res.text.match(/\{[\s\S]*\}/);
  let parsed: { score?: unknown; reason?: unknown } = {};
  try { parsed = m ? JSON.parse(m[0]) : {}; } catch { /* handled below */ }
  const score = Number(parsed.score);
  if (!Number.isFinite(score) || typeof parsed.reason !== "string") throw new ValidationError("The AI didn't return a usable score. Try again.");
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const reason = `AI: ${parsed.reason.slice(0, 300)}`;
  await repo.updateOpportunity(ctx.orgId, id, { score: clamped, scoreReason: reason });
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: id, kind: "ai", authorType: "ai", authorId: null, body: `Sales Manager scored this lead ${clamped}/100. ${parsed.reason}` });
  return { score: clamped, reason };
}

export async function aiSummary(repo: Repo, provider: LLMProvider | null, ctx: AuthContext, id: string) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const p = needAI(provider);
  const o = await loadOpp(repo, ctx, id);
  const t = await transcript(repo, ctx, o);
  if (!t.chat && !t.notes) throw new ValidationError("There's nothing to summarise yet.");
  const res = await withTimeout(p.complete({
    system: "Summarise this sales lead for the business owner in 3 short bullet points in English: what the customer wants, where things stand, and the best next step. Use only the information given.",
    messages: [{ role: "user", content: `Deal: ${o.title}\n\n${t.chat}\n\n${t.notes}` }], maxTokens: 300,
  }), 20000);
  return repo.addOpportunityActivity(ctx.orgId, { opportunityId: id, kind: "ai", authorType: "ai", authorId: null, body: res.text.trim().slice(0, 3000) });
}

export async function draftFollowUp(repo: Repo, provider: LLMProvider | null, ctx: AuthContext, id: string) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const p = needAI(provider);
  const o = await loadOpp(repo, ctx, id);
  if (!o.conversationId) throw new ValidationError("This lead didn't come from a chat, so there's nowhere to send a message. Add a note or call them instead.");
  const [t, org] = await Promise.all([transcript(repo, ctx, o), repo.getOrg(ctx.orgId)]);
  const res = await withTimeout(p.complete({
    system: `Write a short, friendly follow-up message from ${org?.name ?? "the business"} to this customer, in ${t.lang === "ar" ? "Egyptian Arabic" : "English"}. Max 60 words. Refer to what they asked. No invented prices or promises. Output only the message.`,
    messages: [{ role: "user", content: `Deal: ${o.title}\n\nConversation:\n${t.chat}\n\n${t.notes}` }], maxTokens: 250,
  }), 20000);
  const text = res.text.trim().slice(0, 1500);
  const approval = await repo.createApproval(ctx.orgId, { employee: "sales", kind: "followup.send", title: `Follow-up for "${o.title}"`, payload: { opportunityId: o.id, conversationId: o.conversationId, text } });
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: o.id, kind: "ai", authorType: "ai", authorId: null, body: "Sales Manager drafted a follow-up message. It's waiting for approval." });
  return approval;
}

// ---------- Quotations ----------
const lineSchema = z.object({
  description: z.string().trim().min(1, "Each line needs a description").max(300),
  quantity: z.coerce.number().positive("Quantity must be more than zero").max(1_000_000),
  unitPrice: z.coerce.number().min(0, "Price can't be negative").max(100_000_000),
});
const quoteSchema = z.object({
  lines: z.array(lineSchema).min(1, "Add at least one line").max(50),
  validDays: z.coerce.number().int().min(1).max(365).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function createQuote(repo: Repo, ctx: AuthContext, oppId: string, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const d = parse(quoteSchema, body);
  const o = await loadOpp(repo, ctx, oppId);
  const totals = computeQuote(d.lines, await repo.getTaxSettings(ctx.orgId));
  const q = await repo.createQuote(ctx.orgId, {
    opportunityId: o.id, currency: "EGP", lines: d.lines, taxLabel: totals.taxLabel, taxRate: totals.taxRate,
    subtotal: totals.subtotal, tax: totals.tax, total: totals.total, validUntil: addDays(d.validDays ?? 14), notes: d.notes ?? null, createdBy: ctx.userId,
  });
  await repo.updateOpportunity(ctx.orgId, o.id, { value: totals.total });
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: o.id, kind: "quote", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} prepared quotation ${q.number} for ${formatEGP(q.total)}.` });
  return q;
}

export async function sendQuote(repo: Repo, ctx: AuthContext, quoteId: string, f?: Fetch) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  parse(uuid, quoteId);
  const q = await repo.getQuote(ctx.orgId, quoteId);
  if (!q) throw new NotFoundError("Quotation not found");
  const o = await loadOpp(repo, ctx, q.opportunityId);
  const updated = await repo.updateQuote(ctx.orgId, q.id, { status: "sent", sentAt: new Date().toISOString() });
  if (o.stage === "new" || o.stage === "qualified") await repo.updateOpportunity(ctx.orgId, o.id, { stage: "quote_sent" });
  let delivery: { ok: true } | { ok: false; error: string } = { ok: false, error: "This lead has no chat, so send the quotation yourself (print or PDF)." };
  if (o.conversationId) {
    const conv = await repo.getConversation(ctx.orgId, o.conversationId);
    const lastCustomer = (await repo.listMessages(ctx.orgId, o.conversationId, 30)).filter((m) => m.sender === "customer").at(-1);
    const org = await repo.getOrg(ctx.orgId);
    const ar = lastCustomer ? detectLanguage(lastCustomer.body) === "ar" : org?.defaultLocale === "ar";
    const lines = q.lines.map((l) => `• ${l.description} × ${l.quantity}: ${formatEGP(l.quantity * l.unitPrice, ar ? "ar" : "en")}`).join("\n");
    const text = ar
      ? `عرض سعر ${q.number}\n${lines}\nالإجمالي: ${formatEGP(q.total, "ar")}${q.taxRate != null ? ` شامل ${q.taxLabel} ${q.taxRate}%` : ""}\nساري حتى ${q.validUntil}.`
      : `Quotation ${q.number}\n${lines}\nTotal: ${formatEGP(q.total)}${q.taxRate != null ? ` incl. ${q.taxLabel} ${q.taxRate}%` : ""}\nValid until ${q.validUntil}.`;
    if (conv) {
      await repo.addMessage(ctx.orgId, conv.id, { sender: "agent", authorId: ctx.userId, body: text });
      delivery = await deliver(repo, ctx.orgId, conv, text, f);
    }
  }
  await repo.addOpportunityActivity(ctx.orgId, { opportunityId: o.id, kind: "quote", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} sent quotation ${q.number}${delivery.ok ? " to the customer's chat" : ""}.` });
  return { quote: updated, delivery };
}

export async function setQuoteOutcome(repo: Repo, ctx: AuthContext, quoteId: string, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const { status } = parse(z.object({ status: z.enum(["accepted", "declined"]) }), body);
  parse(uuid, quoteId);
  const q = await repo.getQuote(ctx.orgId, quoteId);
  if (!q) throw new NotFoundError("Quotation not found");
  const updated = await repo.updateQuote(ctx.orgId, q.id, { status });
  if (status === "accepted") await moveStage(repo, ctx, q.opportunityId, { stage: "won" }).then(() => repo.updateOpportunity(ctx.orgId, q.opportunityId, { value: q.total }));
  else await repo.addOpportunityActivity(ctx.orgId, { opportunityId: q.opportunityId, kind: "quote", authorType: "user", authorId: ctx.userId, body: `Quotation ${q.number} was declined.` });
  return updated;
}

// ---------- Settings ----------
const taxSchema = z.object({
  enabled: z.boolean(),
  label: z.string().trim().min(1).max(30).default("VAT"),
  rate: z.union([z.null(), z.number().min(0).max(100), z.string().trim().regex(/^\d+(\.\d+)?$/).transform(Number).pipe(z.number().max(100))]).optional(),
}).refine((t) => !t.enabled || (t.rate != null), "Enter the tax rate before switching tax on");

export async function getTax(repo: Repo, ctx: AuthContext) {
  requirePermission(ctx, "sales.read");
  return repo.getTaxSettings(ctx.orgId);
}

export async function saveTax(repo: Repo, ctx: AuthContext, body: unknown) {
  requirePermission(ctx, "billing.manage");
  const t = parse(taxSchema, body);
  const before = await repo.getTaxSettings(ctx.orgId);
  const saved = await repo.saveTaxSettings(ctx.orgId, { enabled: t.enabled, label: t.label, rate: t.rate ?? null }, ctx.userId);
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "tax_settings.updated", entity: "tax_settings", entityId: null, before, after: saved });
  return saved;
}

export async function setTarget(repo: Repo, ctx: AuthContext, body: unknown) {
  await requireSales(repo, ctx);
  requirePermission(ctx, "sales.manage");
  const { amount } = parse(z.object({ amount: money }), body);
  const month = `${new Date().toISOString().slice(0, 7)}-01`;
  await repo.setSalesTarget(ctx.orgId, month, amount);
  return { month, amount };
}
