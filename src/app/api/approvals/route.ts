import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { listApprovals } from "@/lib/approvals/service";
void readJson;

export async function GET(req: Request) {
  return handle(async () => { const ctx = await requireAuth(); return json(await listApprovals(getRepo(), ctx, new URL(req.url).searchParams.get("status") ?? undefined)); });
}
