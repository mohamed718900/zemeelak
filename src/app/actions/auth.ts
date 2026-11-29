"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { getRepo } from "@/lib/data";
import { DEMO_COOKIE, supabaseServer } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";

const loc = (v: FormDataEntryValue | null) => (typeof v === "string" && isLocale(v) ? v : "ar");

export async function demoLogin(form: FormData) {
  const store = await cookies(); // read first: some hosts lose request context after other awaits
  const locale = loc(form.get("locale"));
  if (getEnv().mode !== "demo") redirect(`/${locale}/login`);
  const userId = String(form.get("userId") ?? "");
  const member = await getRepo().getMember(userId);
  if (!member) redirect(`/${locale}/login?error=1`);
  store.set(DEMO_COOKIE, userId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8 });
  redirect(`/${locale}/app`);
}

const loginSchema = z.object({ email: z.string().trim().email().max(200), password: z.string().min(8).max(200) });

export async function passwordLogin(form: FormData) {
  const locale = loc(form.get("locale"));
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success || getEnv().mode !== "production") redirect(`/${locale}/login?error=1`);
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword(parsed.data);
  if (error) redirect(`/${locale}/login?error=1`);
  redirect(`/${locale}/app`);
}

const signupSchema = z.object({
  company: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  country: z.literal("EG"),
});

export async function signup(form: FormData) {
  const h = await headers(); // read first: some hosts lose request context after other awaits
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const locale = loc(form.get("locale"));
  if (getEnv().mode !== "production") redirect(`/${locale}/signup`);
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect(`/${locale}/signup?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  const d = parsed.data;
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signUp({ email: d.email, password: d.password, options: { emailRedirectTo: `${origin}/auth/callback?locale=${locale}`, data: { display_name: d.name, company: d.company, country: d.country, locale } } });
  if (error || !data.user) redirect(`/${locale}/signup?error=${encodeURIComponent(error?.message ?? "Sign-up failed")}`);
  if (!data.session) redirect(`/${locale}/login?confirm=1`); // email confirmation required; workspace is created on first sign-in
  const { error: orgErr } = await sb.rpc("create_organization", { p_name: d.company, p_display_name: d.name, p_email: d.email, p_country: d.country, p_locale: locale });
  if (orgErr) redirect(`/${locale}/signup?error=${encodeURIComponent(orgErr.message)}`);
  redirect(`/${locale}/app`);
}

export async function signOut(form: FormData) {
  const store = await cookies();
  const locale = loc(form.get("locale"));
  const env = getEnv();
  store.delete(DEMO_COOKIE);
  if (env.mode === "production") await (await supabaseServer()).auth.signOut();
  redirect(`/${locale}`);
}
