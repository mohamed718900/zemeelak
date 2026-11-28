import type { Repo } from "../data/repo";
import { requirePermission, type AuthContext } from "../cs/inbox";
import { NotFoundError, ValidationError } from "../errors";
import { parse, uuid } from "../cs/validate";
import { chunkText, extractText, kindOf, MAX_UPLOAD_BYTES } from "./extract";
import { z } from "zod";

export async function listDocuments(repo: Repo, ctx: AuthContext) {
  requirePermission(ctx, "knowledge.manage");
  return repo.listDocuments(ctx.orgId);
}

export interface UploadedFile { name: string; type: string; bytes: Uint8Array }

export async function uploadDocument(repo: Repo, ctx: AuthContext, file: UploadedFile) {
  requirePermission(ctx, "knowledge.manage");
  const name = file.name.replace(/[\\/]/g, "_").slice(0, 200).trim();
  if (!name) throw new ValidationError("The file needs a name");
  if (!kindOf(name)) throw new ValidationError("Unsupported file type. Upload PDF, Word (.docx), Excel (.xlsx), CSV or text files.");
  if (file.bytes.byteLength === 0) throw new ValidationError("The file is empty");
  if (file.bytes.byteLength > MAX_UPLOAD_BYTES) throw new ValidationError("The file is larger than 10 MB");

  const doc = await repo.createDocument(ctx.orgId, { title: name, mimeType: file.type || "application/octet-stream", sizeBytes: file.bytes.byteLength, uploadedBy: ctx.userId });
  try {
    const text = await extractText(file.bytes, name);
    const chunks = chunkText(text);
    if (chunks.length === 0) {
      const error = "No readable text found. If this is a scanned PDF, export it with text or upload a Word version.";
      await repo.updateDocument(ctx.orgId, doc.id, { status: "failed", error });
      throw new ValidationError(error);
    }
    await repo.storeOriginal(ctx.orgId, doc.id, name, file.bytes, file.type);
    await repo.addChunks(ctx.orgId, doc.id, chunks);
    const ready = await repo.updateDocument(ctx.orgId, doc.id, { status: "ready", chunkCount: chunks.length, error: null });
    await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} uploaded "${name}" to the knowledge base (waiting for approval)`, targetType: "knowledge_document", targetId: doc.id });
    return ready;
  } catch (err) {
    if (err instanceof ValidationError) {
      await repo.updateDocument(ctx.orgId, doc.id, { status: "failed", error: err.message }).catch(() => {});
      throw err;
    }
    console.error("[knowledge] extraction failed", err);
    const error = "We couldn't read this file. It may be damaged or password-protected.";
    await repo.updateDocument(ctx.orgId, doc.id, { status: "failed", error }).catch(() => {});
    throw new ValidationError(error);
  }
}

const patchSchema = z.object({ approved: z.boolean() });

export async function setApproval(repo: Repo, ctx: AuthContext, id: string, body: unknown) {
  requirePermission(ctx, "knowledge.manage");
  parse(uuid.or(z.string().regex(/^doc-[\w-]+$/)), id); // demo documents use readable ids
  const { approved } = parse(patchSchema, body);
  const doc = await repo.getDocument(ctx.orgId, id);
  if (!doc) throw new NotFoundError("Document not found");
  if (approved && doc.status !== "ready") throw new ValidationError("Only documents that were read successfully can be approved");
  const updated = await repo.updateDocument(ctx.orgId, id, { approved });
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: approved ? "knowledge.approved" : "knowledge.unapproved", entity: "knowledge_documents", entityId: id, before: { approved: doc.approved }, after: { approved } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} ${approved ? "approved" : "withdrew"} "${doc.title}" ${approved ? "for" : "from"} customer answers`, targetType: "knowledge_document", targetId: id });
  return updated;
}

export async function removeDocument(repo: Repo, ctx: AuthContext, id: string) {
  requirePermission(ctx, "knowledge.manage");
  const doc = await repo.getDocument(ctx.orgId, id);
  if (!doc) throw new NotFoundError("Document not found");
  await repo.deleteDocument(ctx.orgId, id);
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "knowledge.deleted", entity: "knowledge_documents", entityId: id, before: { title: doc.title } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} deleted "${doc.title}" from the knowledge base`, targetType: "knowledge_document", targetId: id });
}
