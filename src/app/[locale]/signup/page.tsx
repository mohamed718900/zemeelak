import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnv } from "@/lib/env";
import { isLocale, t } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { signup } from "@/app/actions/auth";
import { SetupNotice } from "@/components/SetupNotice";

const COUNTRIES: [string, string, string][] = [["SA", "Saudi Arabia", "السعودية"], ["EG", "Egypt", "مصر"], ["AE", "United Arab Emirates", "الإمارات"], ["KW", "Kuwait", "الكويت"], ["QA", "Qatar", "قطر"], ["BH", "Bahrain", "البحرين"], ["OM", "Oman", "عُمان"], ["OTHER", "Other", "أخرى"]];

export default async function Signup({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ error?: string; plan?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const d = t(locale);
  const env = getEnv();
  if (env.mode === "unconfigured") return <SetupNotice locale={locale} />;
  const enterprise = sp.plan === "enterprise";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <Link href={`/${locale}`}><Logo locale={locale} /></Link>
      <h1 className="text-3xl font-semibold">{d.auth.signup}</h1>
      {enterprise && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-text">{locale === "ar" ? "باقة المؤسسات تُسعَّر بعد عرض توضيحي. نموذج طلب العرض يصل مع لوحة المشرف العام في مرحلة لاحقة، وإلى ذلك الحين يمكنك البدء بالباقة الاحترافية." : "Enterprise is quoted after a demo. The demo request form ships with the super-admin console in a later stage. Until then you can start on Professional."}</p>}
      {sp.error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{sp.error}</p>}
      {env.mode === "demo" ? (
        <div className="card flex flex-col gap-3 p-6">
          <p className="text-sm leading-relaxed text-muted">{d.auth.demoSignup}</p>
          <Link href={`/${locale}/login`} className="btn btn-primary">{d.auth.demoTitle}</Link>
        </div>
      ) : (
        <form action={signup} className="card flex flex-col gap-4 p-6">
          <input type="hidden" name="locale" value={locale} />
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.company}<input name="company" required maxLength={160} className="input" /></label>
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.yourName}<input name="name" required maxLength={120} autoComplete="name" className="input" /></label>
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.country}
            <select name="country" className="input" defaultValue="SA">{COUNTRIES.map(([v, en, ar]) => <option key={v} value={v}>{locale === "ar" ? ar : en}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.email}<input name="email" type="email" required autoComplete="email" className="input" /></label>
          <label className="flex flex-col gap-1.5 text-sm">{d.auth.password}<input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
          <button className="btn btn-primary !min-h-11">{d.auth.signup}</button>
          <span className="text-xs text-muted">{d.auth.trial}</span>
        </form>
      )}
      <p className="text-sm text-muted">{d.auth.haveAccount} <Link href={`/${locale}/login`} className="font-semibold text-accent-text">{d.auth.login}</Link></p>
    </main>
  );
}

export const dynamic = "force-dynamic";
