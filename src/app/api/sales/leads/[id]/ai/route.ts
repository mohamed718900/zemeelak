import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { getProvider } from "@/lib/ai";
import { aiScore, aiSummary, draftFollowUp } from "@/lib/sales/service";
import { RateLimitError, ValidationError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`sales-ai:${ctx.orgId}`, 30, 60_000)) throw new RateLimitError();
    const { action } = (await readJson(req)) as { action?: string };
    const id = (await params).id, repo = getRepo(), p = getProvider();
    if (action === "score") return json(await aiScore(repo, p, ctx, id));
    if (action === "summary") return json({ activity: await aiSummary(repo, p, ctx, id) });
    if (action === "followup") return json({ approval: await draftFollowUp(repo, p, ctx, id) }, 201);
    throw new ValidationError("Unknown action");
  });
}
