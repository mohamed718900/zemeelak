import Link from "next/link";
import { homepage } from "@/lib/i18n/homepage";
import { isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale: Locale = l;
  const c = homepage[locale];
  const other = locale === "ar" ? "en" : "ar";
  const anchors = ["#employees", "#how", "#pricing", "#faq"];

  return (
    <div>
      <header className="bg-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link href={`/${locale}`}><Logo locale={locale} /></Link>
          <nav className="flex flex-wrap gap-7 text-[15px] text-muted">
            {c.nav.map((n, i) => <a key={n} href={anchors[i]} className="hover:text-ink">{n}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <Link href={`/${other}`} className="btn btn-ghost !min-h-9 !px-3" hrefLang={other}>{other === "ar" ? "العربية" : "English"}</Link>
            <ThemeToggle label={locale === "ar" ? "تبديل الوضع الداكن" : "Toggle dark mode"} />
            <Link href={`/${locale}/login`} className="px-2 text-[15px]">{c.signin}</Link>
            <Link href={`/${locale}/signup`} className="btn btn-primary">{c.cta}</Link>
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-14 px-6 pb-24 pt-14">
          <div className="flex flex-[1_1_460px] flex-col gap-6">
            <span className="text-sm font-semibold text-accent-text">{c.eyebrow}</span>
            <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl">{c.h1}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted">{c.desc}</p>
            <div className="flex flex-wrap gap-3">
              <Link href={`/${locale}/signup`} className="btn btn-primary !min-h-12 !px-6 !text-base">{c.cta}</Link>
              <Link href={`/${locale}/try`} className="btn btn-ghost !min-h-12 !px-6 !text-base">{c.cta2}</Link>
            </div>
            <span className="text-sm text-muted">{c.note}</span>
          </div>
          <div className="flex flex-[1_1_380px] flex-col gap-3.5" aria-hidden="true">
            <div className="card flex flex-col gap-3 p-5">
              <div className="flex justify-between text-[13px] text-muted"><span>{c.v.channel}</span><span>{c.v.live}</span></div>
              <div className="max-w-[80%] self-end rounded-2xl bg-soft px-4 py-2.5 text-[15px] leading-relaxed">{c.v.q}</div>
              <div className="max-w-[85%] self-start rounded-2xl bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-on-primary">{c.v.a}</div>
              <span className="text-xs text-accent-text">{c.v.src}</span>
            </div>
            <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex flex-col gap-1"><span className="text-xs font-semibold text-accent-text">{c.v.wait}</span><span className="text-[15px]">{c.v.pay}</span></div>
              <div className="flex gap-2"><span className="btn btn-ghost !min-h-9">{c.v.review}</span><span className="btn btn-primary !min-h-9">{c.v.approve}</span></div>
            </div>
          </div>
        </div>
      </header>

      <section id="how" className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-10 pt-24">
        <div className="flex max-w-2xl flex-col gap-2.5"><h2 className="text-4xl font-semibold">{c.howT}</h2><p className="text-[17px] text-muted">{c.howS}</p></div>
        <div className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
          {c.steps.map((s) => (
            <div key={s.n} className="flex flex-col gap-2.5 border-t-2 border-accent pt-5">
              <span className="text-[15px] text-accent-text">0{s.n}</span>
              <h3 className="text-[22px] font-semibold">{s.t}</h3>
              <p className="leading-relaxed text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="employees" className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-10 pt-20">
        <div className="flex max-w-3xl flex-col gap-2.5"><h2 className="text-4xl font-semibold">{c.empT}</h2><p className="text-[17px] text-muted">{c.empS}</p></div>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">
          {c.emps.map((e) => (
            <div key={e.n} className="card flex flex-col gap-2.5 p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-sm font-semibold text-accent-text">{e.code}</span>
                <span className="text-xs font-semibold text-accent-text">{e.tag}</span>
              </div>
              <h3 className="text-[19px] font-semibold">{e.n}</h3>
              <p className="text-[15px] leading-relaxed text-muted">{e.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-10 pt-20">
        <h2 className="text-4xl font-semibold">{c.featT}</h2>
        <div className="grid gap-x-10 gap-y-9 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
          {c.feats.map((f) => <div key={f.t} className="flex flex-col gap-2"><h3 className="text-xl font-semibold">{f.t}</h3><p className="leading-relaxed text-muted">{f.d}</p></div>)}
        </div>
      </section>

      <section className="mt-16 bg-soft">
        <div className="mx-auto flex max-w-6xl flex-col gap-9 px-6 py-20">
          <h2 className="text-4xl font-semibold">{c.benT}</h2>
          <div className="grid gap-7 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">
            {c.bens.map((b) => <div key={b.t} className="flex flex-col gap-2"><h3 className="text-xl font-semibold leading-snug">{b.t}</h3><p className="text-[15px] leading-relaxed text-muted">{b.d}</p></div>)}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-10 pt-24">
        <div className="flex flex-col gap-2.5"><h2 className="text-4xl font-semibold">{c.priceT}</h2><p className="text-[17px] text-muted">{c.priceS}</p></div>
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
          {c.plans.map((p, i) => {
            const hi = i === 1;
            return (
              <div key={p.n} className={`flex flex-col gap-4 rounded-[20px] border p-7 ${hi ? "border-primary bg-primary text-on-primary" : "border-line bg-surface"}`}>
                <div className="flex items-center justify-between"><h3 className="text-[22px] font-semibold">{p.n}</h3><span className="text-xs font-semibold opacity-80">{p.tag}</span></div>
                <div className="flex items-baseline gap-1.5"><span className="text-4xl font-semibold">{p.price}</span><span className="text-sm opacity-80">{p.per}</span></div>
                <p className="text-[15px] leading-relaxed opacity-85">{p.d}</p>
                <ul className="flex flex-col gap-2.5 text-[15px]">{p.f.map((x) => <li key={x} className="flex gap-2.5"><span aria-hidden="true">✓</span><span>{x}</span></li>)}</ul>
                <Link href={`/${locale}/signup${i === 2 ? "?plan=enterprise" : ""}`} className={`btn mt-auto !min-h-12 ${hi ? "bg-surface text-ink" : "btn-ghost"}`}>{p.cta}</Link>
              </div>
            );
          })}
        </div>
      </section>

      <section id="faq" className="mx-auto flex max-w-6xl flex-col gap-8 px-6 pb-10 pt-20">
        <h2 className="text-4xl font-semibold">{c.faqT}</h2>
        <div className="grid gap-x-12 [grid-template-columns:repeat(auto-fit,minmax(420px,1fr))]">
          {c.faq.map((q) => (
            <details key={q.q} className="border-t border-line py-5" open>
              <summary className="cursor-pointer text-[17px] font-semibold">{q.q}</summary>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{q.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-6">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-[20px] bg-soft px-12 py-14">
          <div className="flex max-w-2xl flex-col gap-2.5"><h2 className="text-3xl font-semibold">{c.bandT}</h2><p className="leading-relaxed text-muted">{c.bandS}</p></div>
          <Link href={`/${locale}/signup`} className="btn btn-primary !min-h-12 !px-6 !text-base">{c.cta}</Link>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-10 px-6 pb-10 pt-16">
        <div className="flex flex-wrap justify-between gap-12">
          <div className="flex max-w-xs flex-col gap-2.5"><Logo locale={locale} size={28} /><span className="text-[15px] leading-relaxed text-muted">{c.tagline}</span></div>
          <div className="flex flex-wrap gap-16">
            {c.cols.map((col) => (
              <div key={col.h} className="flex flex-col gap-2.5 text-[15px]">
                <span className="font-semibold">{col.h}</span>
                {col.l.map((x) => <span key={x} className="text-muted">{x}</span>)}
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-line pt-5 text-sm text-muted">{c.copy}</div>
      </footer>
    </div>
  );
}
