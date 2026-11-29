import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { getTax, saveTax } from "@/lib/sales/service";

export async function GET() {
  return handle(async () => json({ tax: await getTax(getRepo(), await requireAuth()) }));
}
export async function PUT(req: Request) {
  return handle(async () => { const ctx = await requireAuth(); return json({ tax: await saveTax(getRepo(), ctx, await readJson(req)) }); });
}
