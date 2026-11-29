import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { finishPendingSignup, supabaseServer } from "@/lib/auth";
import { getEnv } from "@/lib/env";

/**
 * Supabase sends people here from the confirmation email. We exchange the
 * code (or token hash) for a session, create the workspace if this is a new
 * sign-up, then send them into the app.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const locale = url.searchParams.get("locale") === "en" ? "en" : "ar";
  const fail = NextResponse.redirect(new URL(`/${locale}/login?error=1`, url.origin));
  if (getEnv().mode !== "production") return fail;
  const sb = await supabaseServer();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && type ? await sb.auth.verifyOtp({ token_hash: tokenHash, type }) : { error: new Error("missing code") };
  if (error) return fail;
  await finishPendingSignup();
  return NextResponse.redirect(new URL(`/${locale}/app`, url.origin));
}
