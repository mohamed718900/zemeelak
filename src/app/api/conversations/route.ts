import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { listInbox } from "@/lib/cs/inbox";
import { handle, json } from "@/lib/http";
import { RateLimitError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import type { ConversationStatus } from "@/lib/data/types";

const STATUSES: ConversationStatus[] = ["active_ai", "waiting_human", "active_human", "resolved"];

export async function GET(req: Request) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`api:${ctx.userId}`, 240, 60_000)) throw new RateLimitError();
    const u = new URL(req.url);
    const s = u.searchParams.get("status") as ConversationStatus | null;
    const list = await listInbox(getRepo(), ctx, { status: s && STATUSES.includes(s) ? s : undefined, q: u.searchParams.get("q") ?? undefined });
    return json({ conversations: list });
  });
}
