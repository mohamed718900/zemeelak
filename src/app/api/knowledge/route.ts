import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { listDocuments, uploadDocument } from "@/lib/knowledge/service";
import { MAX_UPLOAD_BYTES } from "@/lib/knowledge/extract";
import { handle, json } from "@/lib/http";
import { AppError, RateLimitError, ValidationError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

export async function GET() {
  return handle(async () => {
    const ctx = await requireAuth();
    return json({ documents: await listDocuments(getRepo(), ctx) });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await requireAuth();
    if (!rateLimit(`upload:${ctx.userId}`, 30, 60_000)) throw new RateLimitError();
    if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 100_000) throw new AppError("The file is larger than 10 MB", 413, "too_large");
    let form: FormData;
    try { form = await req.formData(); } catch { throw new ValidationError("Send the file as form data"); }
    const file = form.get("file");
    if (!(file instanceof File)) throw new ValidationError("No file received");
    const doc = await uploadDocument(getRepo(), ctx, { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
    return json({ document: doc }, 201);
  });
}
