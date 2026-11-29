import { getRepo } from "@/lib/data";
import { getProvider } from "@/lib/ai";
import { getEnv } from "@/lib/env";
import { handleCustomerMessage } from "@/lib/cs/engine";
import { handle, json, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { RateLimitError } from "@/lib/errors";
import { captureLead } from "@/lib/sales/service";

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await readJson(req)) as Record<string, unknown>;
    const ip = clientIp(req);
    if (!rateLimit(`widget:ip:${ip}`, 40, 60_000) || !rateLimit(`widget:tok:${String(body?.visitorToken)}`, 15, 60_000)) throw new RateLimitError();
    const repo = getRepo();
    const result = await handleCustomerMessage({ repo, provider: getProvider(), timeoutMs: getEnv().aiTimeoutMs, onCustomerMessage: async (orgId, convId) => { await captureLead(repo, orgId, convId); } }, body);
    return json({
      conversationId: result.conversationId,
      status: result.status,
      handedOver: result.handedOver,
      messages: result.messages.map((m) => ({ id: m.id, sender: m.sender, body: m.body, sources: m.sources, createdAt: m.createdAt })),
    });
  });
}
