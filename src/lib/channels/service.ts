import { z } from "zod";
import type { Repo } from "../data/repo";
import type { Conversation, Integration, IntegrationChannel } from "../data/types";
import { requirePermission, type AuthContext } from "../cs/inbox";
import { parse } from "../cs/validate";
import { ValidationError } from "../errors";
import { decrypt, encrypt } from "../security/crypto";
import { sendText, verifyAndSubscribe, WhatsAppError, type Fetch } from "./whatsapp";

export const CHANNELS: IntegrationChannel[] = ["web", "whatsapp", "instagram", "email"];
/** Channels that can actually be connected in this version. The others say so plainly. */
export const AVAILABLE: Record<IntegrationChannel, boolean> = { web: true, whatsapp: true, instagram: false, email: false };

/** What the dashboard may see: never the encrypted secret. */
export function publicView(i: Integration) {
  return { channel: i.channel, status: i.status, available: AVAILABLE[i.channel], config: i.config, lastError: i.lastError, updatedAt: i.updatedAt };
}

export async function listChannels(repo: Repo, ctx: AuthContext) {
  const all = await repo.listIntegrations(ctx.orgId);
  return CHANNELS.map((c) => all.find((i) => i.channel === c)).filter(Boolean).map((i) => publicView(i!));
}

const digits = (label: string) => z.string().trim().regex(/^\d{6,25}$/, `${label} should be the number shown in Meta's WhatsApp settings`);
const waSchema = z.object({
  phoneNumberId: digits("Phone number ID"),
  wabaId: digits("WhatsApp Business Account ID"),
  accessToken: z.string().trim().min(20, "Access token looks too short").max(1000),
});

export async function connectWhatsApp(repo: Repo, ctx: AuthContext, body: unknown, f: Fetch = fetch) {
  requirePermission(ctx, "team.manage");
  const creds = parse(waSchema, body);
  const taken = await repo.findIntegrationByExternalId("whatsapp", creds.phoneNumberId);
  if (taken && taken.orgId !== ctx.orgId) throw new ValidationError("This WhatsApp number is already connected to another Zemeelak account.");
  let info: { displayPhone: string; verifiedName: string };
  try {
    info = await verifyAndSubscribe(f, creds);
  } catch (err) {
    const msg = err instanceof WhatsAppError ? err.message : "Connection test failed";
    await repo.upsertIntegration(ctx.orgId, "whatsapp", { status: "error", lastError: msg });
    throw new ValidationError(`WhatsApp didn't accept these details: ${msg}`);
  }
  const saved = await repo.upsertIntegration(ctx.orgId, "whatsapp", {
    status: "live", externalId: creds.phoneNumberId, lastError: null,
    config: { displayPhone: info.displayPhone, verifiedName: info.verifiedName, wabaId: creds.wabaId, phoneNumberId: creds.phoneNumberId },
    secret: encrypt(JSON.stringify({ accessToken: creds.accessToken })),
  });
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "integration.connected", entity: "integrations", entityId: null, after: { channel: "whatsapp", phone: info.displayPhone } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} connected WhatsApp ${info.displayPhone}`, targetType: "integration", targetId: null });
  return publicView(saved);
}

export async function disconnect(repo: Repo, ctx: AuthContext, channel: IntegrationChannel) {
  requirePermission(ctx, "team.manage");
  if (channel === "web") throw new ValidationError("The website chat can't be disconnected. Remove the script from your site instead.");
  const saved = await repo.upsertIntegration(ctx.orgId, channel, { status: "not_connected", externalId: null, secret: null, config: {}, lastError: null });
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "integration.disconnected", entity: "integrations", entityId: null, after: { channel } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} disconnected ${channel}`, targetType: "integration", targetId: null });
  return publicView(saved);
}

export function whatsappCustomerKey(waId: string) {
  return `wa_${waId.replace(/\D/g, "")}`;
}

/** Sends an AI, system or agent message out to the customer's channel. The website widget reads messages itself. */
export async function deliver(repo: Repo, orgId: string, conv: Conversation, text: string, f: Fetch = fetch): Promise<{ ok: true } | { ok: false; error: string }> {
  if (conv.channel === "web") return { ok: true };
  if (conv.channel !== "whatsapp") return { ok: false, error: `${conv.channel} replies aren't available yet` };
  const integ = await repo.getIntegration(orgId, "whatsapp");
  if (!integ || integ.status !== "live" || !integ.secret || !integ.externalId) return { ok: false, error: "WhatsApp isn't connected, so the customer didn't receive this message." };
  const customer = await repo.getCustomer(orgId, conv.customerId);
  const to = customer?.visitorToken?.startsWith("wa_") ? customer.visitorToken.slice(3) : customer?.phone?.replace(/\D/g, "");
  if (!to) return { ok: false, error: "This customer has no WhatsApp number on file." };
  try {
    const { accessToken } = JSON.parse(decrypt(integ.secret)) as { accessToken: string };
    await sendText(f, { phoneNumberId: integ.externalId, accessToken }, to, text);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof WhatsAppError ? err.message : "Couldn't send the WhatsApp message";
    // Meta only allows free-form replies within 24 hours of the customer's last message.
    const hint = /24|re-?engagement|outside.*window/i.test(msg) ? " WhatsApp only allows free replies within 24 hours of the customer's last message." : "";
    await repo.upsertIntegration(orgId, "whatsapp", { lastError: msg });
    return { ok: false, error: msg + hint };
  }
}
