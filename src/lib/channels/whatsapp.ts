import { createHmac, timingSafeEqual } from "crypto";

/**
 * WhatsApp Business Cloud API adapter (Meta Graph API).
 * The platform owner runs one Meta app whose webhook points at
 * /api/channels/whatsapp/webhook. Each business connects its own number by
 * giving its phone number id, WhatsApp Business Account id and a permanent token.
 */
export type Fetch = typeof fetch;

const graph = () => `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION ?? "v21.0"}`;

export class WhatsAppError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = "WhatsAppError"; }
}

async function call(f: Fetch, path: string, token: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await f(`${graph()}/${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  } catch {
    throw new WhatsAppError("Couldn't reach WhatsApp. Check the server's internet connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } }).error?.message ?? `WhatsApp returned ${res.status}`;
    throw new WhatsAppError(msg, res.status);
  }
  return body as Record<string, unknown>;
}

/** Confirms the token can use this phone number and subscribes our app to the business account's webhooks. */
export async function verifyAndSubscribe(f: Fetch, creds: { phoneNumberId: string; wabaId: string; accessToken: string }) {
  const phone = await call(f, `${encodeURIComponent(creds.phoneNumberId)}?fields=display_phone_number,verified_name`, creds.accessToken);
  await call(f, `${encodeURIComponent(creds.wabaId)}/subscribed_apps`, creds.accessToken, { method: "POST" });
  return { displayPhone: String(phone.display_phone_number ?? ""), verifiedName: String(phone.verified_name ?? "") };
}

export async function sendText(f: Fetch, creds: { phoneNumberId: string; accessToken: string }, to: string, body: string) {
  const r = await call(f, `${encodeURIComponent(creds.phoneNumberId)}/messages`, creds.accessToken, {
    method: "POST",
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: body.slice(0, 4096) } }),
  });
  return (r.messages as { id: string }[] | undefined)?.[0]?.id ?? null;
}

export function verifySignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex"));
  const given = Buffer.from(header.slice(7));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export interface InboundWhatsApp { phoneNumberId: string; from: string; name: string | null; text: string; messageId: string; kind: "text" | "unsupported" }

/** Pulls customer messages out of a webhook payload. Delivery receipts and other events are ignored. */
export function parseWebhook(payload: unknown): InboundWhatsApp[] {
  const out: InboundWhatsApp[] = [];
  const entries = (payload as { entry?: unknown[] })?.entry ?? [];
  for (const e of entries as { changes?: { value?: Record<string, unknown> }[] }[]) {
    for (const ch of e.changes ?? []) {
      const v = ch.value ?? {};
      const phoneNumberId = String((v.metadata as { phone_number_id?: string })?.phone_number_id ?? "");
      const contacts = (v.contacts as { wa_id: string; profile?: { name?: string } }[] | undefined) ?? [];
      for (const m of (v.messages as { id: string; from: string; type: string; text?: { body: string }; button?: { text: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } } }[] | undefined) ?? []) {
        const name = contacts.find((c) => c.wa_id === m.from)?.profile?.name ?? null;
        const text = m.type === "text" ? m.text?.body : m.type === "button" ? m.button?.text : m.type === "interactive" ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title) : undefined;
        if (!phoneNumberId || !m.from || !m.id) continue;
        out.push({ phoneNumberId, from: m.from, name, text: text ?? "", messageId: m.id, kind: text ? "text" : "unsupported" });
      }
    }
  }
  return out;
}
