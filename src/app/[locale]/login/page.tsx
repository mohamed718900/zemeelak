import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnv } from "@/lib/env";
import { getRepo } from "@/lib/data";
import { isLocale, t } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { demoLogin, passwordLogin } from "@/app/actions/auth";
import { SetupNotice } from "@/components/SetupNotice";
import type { Member } from "@/lib/data/types";

export default async function Login({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ error?: string; confirm?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const d = t(locale);
  const env = getEnv();
  if (env.mode === "unconfigured") return <SetupNotice locale={locale} />;
  let demoMembers: Member[] = [];
  if (env.mode === "demo") {
    const repo = getRepo();
    const orgs = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"];
    demoMembers = (await Promise.all(orgs.map((o) => repo.listMembers(o)))).flat();
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <Link href={`/${locale}`}><Logo locale={locale} /></Link>
      <h1 className="text-3xl font-semibold">{d.auth.login}</h1>
      {sp.error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{d.auth.error}</p>}
      {sp.confirm && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-text">{locale === "ar" ? "تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول." : "Check your email to confirm your account, then sign in."}</p>}
      {env.mode === "production" ? (
        <form action={passwordLogin} className="card flex flex-col gap-4 p-6">
          <input type="hidden" name="locale" value={locale} />
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.email}<input name="email" type="email" required autoComplete="email" className="input" /></label>
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.password}<input name="password" type="password" required minLength={8} autoComplete="current-password" className="input" /></label>
          <button className="btn btn-primary !min-h-11">{d.auth.login}</button>
        </form>
      ) : (
        <div className="card flex flex-col gap-3 p-6">
          <h2 className="font-semibold">{d.auth.demoTitle}</h2>
          <p className="text-sm text-muted">{d.auth.demoHelp}</p>
          {demoMembers.map((m) => (
            <form key={m.userId} action={demoLogin}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="userId" value={m.userId} />
              <button className="flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-start hover:bg-soft">
                <span className="flex flex-col"><span className="font-medium">{m.displayName}</span><span className="text-xs text-muted">{m.email}</span></span>
                <span className="badge bg-accent-soft text-accent-text">{m.role}</span>
              </button>
            </form>
          ))}
        </div>
      )}
      <p className="text-sm text-muted">{d.auth.noAccount} <Link href={`/${locale}/signup`} className="font-semibold text-accent-text">{d.auth.signup}</Link></p>
    </main>
  );
}

export const dynamic = "force-dynamic";
