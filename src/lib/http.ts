import "server-only";
import { NextResponse } from "next/server";
import { AppError } from "./errors";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Wraps a route handler: known errors become clear JSON responses, unknown ones are logged and hidden. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return json({ error: err.message, code: err.code }, err.status);
    console.error("[api] unexpected error", err);
    return json({ error: "Something went wrong on our side. Please try again.", code: "server_error" }, 500);
  }
}

export async function readJson(req: Request): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 20_000) throw new AppError("Request too large", 413, "too_large");
  try { return await req.json(); } catch { throw new AppError("Request body must be JSON", 400, "invalid_json"); }
}
