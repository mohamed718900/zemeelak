import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { getThread, updateConversation } from "@/lib/cs/inbox";
import { handle, json, readJson } from "@/lib/http";
import { RateLimitError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`api:${ctx.userId}`, 240, 60_000)) throw new RateLimitError();
    return json(await getThread(getRepo(), ctx, (await params).id));
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`api:${ctx.userId}`, 240, 60_000)) throw new RateLimitError();
    const conv = await updateConversation(getRepo(), ctx, (await params).id, await readJson(req));
    return json({ conversation: conv });
  });
}
