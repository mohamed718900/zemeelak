import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { setTarget } from "@/lib/sales/service";

export async function PUT(req: Request) {
  return handle(async () => { const ctx = await requireAuth(); return json(await setTarget(getRepo(), ctx, await readJson(req))); });
}
