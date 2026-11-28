import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { removeDocument, setApproval } from "@/lib/knowledge/service";
import { handle, json, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const ctx = await requireAuth();
    return json({ document: await setApproval(getRepo(), ctx, (await params).id, await readJson(req)) });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const ctx = await requireAuth();
    await removeDocument(getRepo(), ctx, (await params).id);
    return json({ ok: true });
  });
}
