import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { sendQuote } from "@/lib/sales/service";
void readJson;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => { const ctx = await requireAuth(); return json(await sendQuote(getRepo(), ctx, (await params).id)); });
}
