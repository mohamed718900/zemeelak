import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { leadDetail, updateLead } from "@/lib/sales/service";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return handle(async () => { const ctx = await requireAuth(); return json(await leadDetail(getRepo(), ctx, (await params).id)); });
}
export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => { const ctx = await requireAuth(); return json({ lead: await updateLead(getRepo(), ctx, (await params).id, await readJson(req)) }); });
}
