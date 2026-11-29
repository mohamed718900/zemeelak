import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { dashboard, pipeline } from "@/lib/sales/service";
void readJson;

export async function GET() {
  return handle(async () => {
    const ctx = await requireAuth();
    const repo = getRepo();
    return json({ dashboard: await dashboard(repo, ctx), pipeline: await pipeline(repo, ctx) });
  });
}
