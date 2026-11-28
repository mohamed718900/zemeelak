import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { SetupError } from "../errors";

/**
 * Encrypts channel credentials (for example WhatsApp access tokens) before they
 * are stored. Key: ENCRYPTION_KEY, 32 random bytes as base64 or hex.
 * Generate one with:  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 */
const g = globalThis as unknown as { __zmDemoKey?: Buffer };

function key(): Buffer {
  const raw = process.env.ENCRYPTION_KEY ?? "";
  if (raw) {
    const k = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
    if (k.length !== 32) throw new SetupError("ENCRYPTION_KEY must be 32 bytes (base64 or hex).");
    return k;
  }
  // Demo mode only: a throwaway key that lives as long as the in-memory data does.
  if (process.env.DEMO_MODE === "true" && !process.env.SUPABASE_SERVICE_ROLE_KEY) return (g.__zmDemoKey ??= randomBytes(32));
  throw new SetupError("ENCRYPTION_KEY is not set, so channel credentials can't be stored safely. See README.md.");
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decrypt(token: string): string {
  const [v, iv, tag, data] = token.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}
