import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { createLead } from "@/lib/sales/service";

export async function POST(req: Request) {
  return handle(async () => { const ctx = await requireAuth(); return json({ lead: await createLead(getRepo(), ctx, await readJson(req)) }, 201); });
}
