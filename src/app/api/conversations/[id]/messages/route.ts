import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { agentReply } from "@/lib/cs/inbox";
import { handle, json, readJson } from "@/lib/http";
import { RateLimitError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`reply:${ctx.userId}`, 60, 60_000)) throw new RateLimitError();
    const msg = await agentReply(getRepo(), ctx, (await params).id, await readJson(req));
    return json({ message: msg }, 201);
  });
}
