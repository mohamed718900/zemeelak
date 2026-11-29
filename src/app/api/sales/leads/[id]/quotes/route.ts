import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { createQuote } from "@/lib/sales/service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => { const ctx = await requireAuth(); return json({ quote: await createQuote(getRepo(), ctx, (await params).id, await readJson(req)) }, 201); });
}
