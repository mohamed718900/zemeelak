import { getRepo } from "@/lib/data";
import { getProvider } from "@/lib/ai";
import { getEnv } from "@/lib/env";
import { verifySignature } from "@/lib/channels/whatsapp";
import { processWhatsAppWebhook } from "@/lib/channels/webhook";
import { captureLead } from "@/lib/sales/service";

export const runtime = "nodejs";

// Meta calls this once when you save the webhook URL in your Meta app.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === token) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return new Response("WhatsApp is not configured on this server", { status: 503 });
  const raw = await req.text();
  if (raw.length > 1_000_000 || !verifySignature(raw, req.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Invalid signature", { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  // Answer Meta quickly; message failures are logged per message and never cause retries of the whole batch.
  const repo = getRepo();
  await processWhatsAppWebhook({ repo, provider: getProvider(), timeoutMs: getEnv().aiTimeoutMs, onCustomerMessage: async (orgId, convId) => { await captureLead(repo, orgId, convId); } }, payload);
  return new Response("OK", { status: 200 });
}
