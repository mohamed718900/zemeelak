import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAuthContext, finishPendingSignup } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { getRepo } from "@/lib/data";
import { isLocale, t } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SetupNotice } from "@/components/SetupNotice";
import { SideNav } from "@/components/SideNav";
import { signOut } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const env = getEnv();
  const ctxPromise = env.mode === "unconfigured" ? Promise.resolve(null) : getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (env.mode === "unconfigured") return <SetupNotice locale={locale} />;
  let ctx = await ctxPromise;
  if (!ctx && (await finishPendingSignup())) ctx = await getAuthContext();
  if (!ctx) redirect(`/${locale}/login`);
  const org = await getRepo().getOrg(ctx.orgId);
  const d = t(locale);

  return (
    <div className="flex min-h-screen flex-wrap">
      <aside className="flex w-full flex-col gap-1 border-line bg-surface px-3 py-5 md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto md:border-e">
        <div className="flex items-center justify-between px-2 pb-4">
          <Link href={`/${locale}/app`} className="flex flex-col gap-1"><Logo locale={locale} size={28} /><span className="text-xs text-muted">{org?.name}</span></Link>
        </div>
        <SideNav locale={locale} labels={d.nav} />
        <div className="mt-4 rounded-2xl bg-accent-soft p-3 md:mt-auto">
          <div className="text-xs font-semibold text-accent-text">{d.managerTitle}</div>
          <div className="mt-1 text-xs leading-relaxed text-muted">{d.managerSoon}</div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-[999_1_560px] flex-col">
        {env.mode === "demo" && <div className="bg-warn-soft px-6 py-2 text-center text-xs text-warn">{d.demoBanner}</div>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-line bg-surface px-6 py-3">
          <span className="me-auto text-sm text-muted">{ctx.displayName} · {ctx.role}</span>
          <Link href={`/${locale === "ar" ? "en" : "ar"}/app`} className="btn btn-ghost !min-h-9 !px-3">{locale === "ar" ? "English" : "العربية"}</Link>
          <ThemeToggle label={locale === "ar" ? "تبديل الوضع الداكن" : "Toggle dark mode"} />
          <form action={signOut}><input type="hidden" name="locale" value={locale} /><button className="btn btn-ghost !min-h-9">{d.signOut}</button></form>
        </div>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
