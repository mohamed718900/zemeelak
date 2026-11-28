import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { connectWhatsApp, disconnect } from "@/lib/channels/service";
import { handle, json, readJson } from "@/lib/http";
import { RateLimitError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";

export async function PUT(req: Request) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`wa-connect:${ctx.orgId}`, 10, 10 * 60_000)) throw new RateLimitError();
    return json({ channel: await connectWhatsApp(getRepo(), ctx, await readJson(req)) });
  });
}

export async function DELETE() {
  return handle(async () => json({ channel: await disconnect(getRepo(), await requireAuth(), "whatsapp") }));
}
