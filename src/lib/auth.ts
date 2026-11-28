import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getEnv } from "./env";
import { getRepo } from "./data";
import { contextFor, type AuthContext } from "./cs/inbox";
import { UnauthorizedError } from "./errors";

export const DEMO_COOKIE = "zm_demo_user";

export async function supabaseServer() {
  const env = getEnv();
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a server component */ }
      },
    },
  });
}

/** Returns the signed-in user's context, or null. Never trusts client-supplied org ids. */
export async function getAuthContext(): Promise<AuthContext | null> {
  const env = getEnv();
  if (env.mode === "unconfigured") return null;
  const repo = getRepo();
  let userId: string | null = null;
  if (env.mode === "production") {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    userId = data.user?.id ?? null;
  } else {
    userId = (await cookies()).get(DEMO_COOKIE)?.value ?? null;
  }
  if (!userId) return null;
  const member = await repo.getMember(userId);
  return member ? contextFor(member) : null;
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new UnauthorizedError();
  return ctx;
}

/**
 * Production only: a user who confirmed their email after sign-up has no
 * workspace yet. Create it from the details saved at sign-up.
 */
export async function finishPendingSignup(): Promise<boolean> {
  if (getEnv().mode !== "production") return false;
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const u = data.user;
  if (!u) return false;
  if (await getRepo().getMember(u.id)) return false;
  const m = (u.user_metadata ?? {}) as Record<string, string>;
  if (!m.company) return false;
  const { error } = await sb.rpc("create_organization", { p_name: m.company, p_display_name: m.display_name ?? u.email, p_email: u.email, p_country: m.country ?? "EG", p_locale: m.locale ?? "ar" });
  if (error) { console.error("[signup] could not create workspace", error.message); return false; }
  return true;
}
