import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { hire, release } from "@/lib/employees/service";
void readJson;
type Ctx = { params: Promise<{ kind: string }> };

export async function POST(_req: Request, { params }: Ctx) {
  return handle(async () => { const ctx = await requireAuth(); await hire(getRepo(), ctx, (await params).kind); return json({ ok: true }); });
}
export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => { const ctx = await requireAuth(); await release(getRepo(), ctx, (await params).kind); return json({ ok: true }); });
}
