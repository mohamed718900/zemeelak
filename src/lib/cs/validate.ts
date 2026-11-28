import { z } from "zod";
import { ValidationError } from "../errors";

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export const messageText = z
  .string({ message: "Message must be text" })
  .transform((s) => s.replace(CONTROL, "").trim())
  .pipe(z.string().min(1, "Message is empty").max(2000, "Message is too long (2,000 characters max)"));

export const visitorToken = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "Invalid visitor token");
export const widgetKey = z.string().regex(/^ws_[A-Za-z0-9_]{4,60}$/, "Invalid workspace key");
export const uuid = z.string().uuid("Invalid id");

export const customerMessageInput = z.object({
  widgetKey,
  visitorToken,
  text: messageText,
  locale: z.enum(["ar", "en"]).optional(),
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/).optional(),
});

export const agentReplyInput = z.object({ text: messageText });
export const patchConversationInput = z
  .object({
    status: z.enum(["active_ai", "waiting_human", "active_human", "resolved"]).optional(),
    assignedTo: z.union([uuid, z.null()]).optional(),
    priority: z.enum(["low", "normal", "high"]).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new ValidationError(r.error.issues.map((i) => i.message).join("; "));
  return r.data;
}
