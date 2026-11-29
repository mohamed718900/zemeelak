import type { Repo } from "../data/repo";
import type { LLMProvider } from "../ai/provider";
import { handleChannelMessage } from "../cs/engine";
import { deliver, whatsappCustomerKey } from "./service";
import { parseWebhook, type Fetch } from "./whatsapp";

const g = globalThis as unknown as { __zmSeen?: Set<string> };
const seen = (g.__zmSeen ??= new Set<string>());

/**
 * Handles a verified WhatsApp webhook payload: routes each message to the
 * business that owns the receiving number, runs it through the AI engine and
 * sends the reply back. Errors for one message never block the others.
 */
export async function processWhatsAppWebhook(deps: { repo: Repo; provider: LLMProvider | null; timeoutMs?: number; fetch?: Fetch; onCustomerMessage?: (orgId: string, conversationId: string) => Promise<void> }, payload: unknown) {
  const results: { messageId: string; outcome: string }[] = [];
  for (const m of parseWebhook(payload)) {
    if (seen.has(m.messageId)) { results.push({ messageId: m.messageId, outcome: "duplicate" }); continue; }
    seen.add(m.messageId);
    if (seen.size > 5000) seen.delete(seen.values().next().value!);

    const integ = await deps.repo.findIntegrationByExternalId("whatsapp", m.phoneNumberId);
    if (!integ || integ.status !== "live") { results.push({ messageId: m.messageId, outcome: "number not connected" }); continue; }
    const org = await deps.repo.getOrg(integ.orgId);
    if (!org) { results.push({ messageId: m.messageId, outcome: "organisation missing" }); continue; }

    try {
      const text = m.kind === "text" ? m.text : org.defaultLocale === "ar" ? "[أرسل العميل رسالة غير نصية]" : "[Customer sent a non-text message]";
      const res = await handleChannelMessage({ repo: deps.repo, provider: deps.provider, timeoutMs: deps.timeoutMs, onCustomerMessage: deps.onCustomerMessage }, {
        org, channel: "whatsapp", customerKey: whatsappCustomerKey(m.from), name: m.name, phone: "+" + m.from, text,
      });
      const conv = await deps.repo.getConversation(org.id, res.conversationId);
      for (const out of res.messages.filter((x) => x.sender !== "customer")) {
        const d = await deliver(deps.repo, org.id, conv!, out.body, deps.fetch);
        if (!d.ok) await deps.repo.logActivity(org.id, { actor: "WhatsApp", actorType: "system", action: `Reply in conversation not delivered: ${d.error}`, targetType: "conversation", targetId: conv!.id });
      }
      results.push({ messageId: m.messageId, outcome: res.handedOver ? "handed over" : "answered" });
    } catch (err) {
      console.error("[whatsapp] failed to process message", err);
      results.push({ messageId: m.messageId, outcome: "error" });
    }
  }
  return results;
}
