"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n/types";
import { formatEGP } from "@/lib/sales/money";

type Stage = "new" | "qualified" | "quote_sent" | "negotiation" | "won" | "lost";
type Lead = { id: string; title: string; customerName: string | null; value: number; stage: Stage; score: number; source: string; atRisk: boolean };
type Dash = { pipelineValue: number; openCount: number; wonValue: number; wonCount: number; conversion: number | null; newLeads: number; target: number | null; targetProgress: number | null; due: { id: string; title: string; nextAction: string | null; nextActionAt: string | null }[]; atRisk: { id: string; title: string; value: number }[] };
type Tax = { enabled: boolean; label: string; rate: number | null };
const STAGES: Stage[] = ["new", "qualified", "quote_sent", "negotiation", "won", "lost"];

export function SalesBoard({ d, locale, canManage, canTax }: { d: Dict["sales"]; locale: "ar" | "en"; canManage: boolean; canTax: boolean }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [dash, setDash] = useState<Dash | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", title: "", value: "" });
  const [target, setTarget] = useState("");
  const [tax, setTax] = useState<Tax | null>(null);
  const [taxSaved, setTaxSaved] = useState(false);
  const egp = (n: number) => formatEGP(n, locale);

  const load = useCallback(async () => {
    const r = await fetch("/api/sales", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "Couldn't load sales"); return; }
    setLeads(j.pipeline); setDash(j.dashboard);
  }, []);
  useEffect(() => {
    load();
    fetch("/api/sales/tax").then((r) => r.ok ? r.json() : null).then((j) => j && setTax(j.tax));
  }, [load]);

  async function post(url: string, body: object, method = "POST") {
    setError(null);
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "Something went wrong"); return null; }
    return j;
  }

  async function move(l: Lead, stage: Stage) {
    let lostReason: string | undefined;
    if (stage === "lost") { lostReason = window.prompt(d.lostReason) ?? undefined; if (!lostReason) return; }
    if (await post(`/api/sales/leads/${l.id}/stage`, { stage, lostReason })) load();
  }

  async function createLead(e: React.FormEvent) {
    e.preventDefault();
    const j = await post("/api/sales/leads", { ...form, value: form.value ? Number(form.value) : undefined });
    if (j) { setShowNew(false); setForm({ name: "", phone: "", email: "", title: "", value: "" }); load(); }
  }

  if (error && !leads) return <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>;
  if (!leads || !dash) return <div className="h-60 animate-pulse rounded-2xl bg-soft" />;

  const kpis: [string, string][] = [
    [d.pipelineValue, egp(dash.pipelineValue)], [d.won, `${egp(dash.wonValue)} · ${dash.wonCount}`],
    [d.conversion, dash.conversion == null ? "—" : `${dash.conversion}%`], [d.newLeads, String(dash.newLeads)],
  ];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
        {kpis.map(([k, v]) => <div key={k} className="card flex flex-col gap-1.5 p-4"><span className="text-xs text-muted">{k}</span><span className="text-xl font-semibold">{v}</span></div>)}
        <div className="card flex flex-col gap-2 p-4">
          <span className="text-xs text-muted">{d.target}</span>
          {dash.target ? (
            <><span className="text-xl font-semibold">{dash.targetProgress}% · {egp(dash.target)}</span><div className="h-1.5 rounded-full bg-soft"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${dash.targetProgress}%` }} /></div></>
          ) : <span className="text-sm text-muted">{d.noTarget}</span>}
          {canManage && (
            <form className="flex gap-1.5" onSubmit={async (e) => { e.preventDefault(); if (await post("/api/sales/target", { amount: Number(target) }, "PUT")) { setTarget(""); load(); } }}>
              <input aria-label={d.target} inputMode="numeric" className="input !py-1 !text-sm" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="EGP" />
              <button className="btn btn-ghost !min-h-8 !text-xs" disabled={!target}>{d.save}</button>
            </form>
          )}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}

      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{d.title}</h2>
        {canManage && <button type="button" className="btn btn-primary" onClick={() => setShowNew(true)}>{d.newLead}</button>}
      </div>
      {leads.length === 0 && <p className="card p-6 text-sm text-muted">{d.empty}</p>}
      <div className="grid gap-3 overflow-x-auto pb-2 [grid-template-columns:repeat(6,minmax(210px,1fr))]">
        {STAGES.map((s) => {
          const col = leads.filter((l) => l.stage === s);
          return (
            <div key={s} className="flex min-h-[220px] flex-col gap-2 rounded-2xl bg-soft p-2.5">
              <div className="flex justify-between px-1 text-sm font-semibold"><span>{d.stages[s]}</span><span className="font-normal text-muted">{col.length ? egp(col.reduce((a, l) => a + l.value, 0)) : ""}</span></div>
              {col.map((l) => (
                <div key={l.id} className="card flex flex-col gap-1.5 p-3">
                  <Link href={`/${locale}/app/sales/${l.id}`} dir="auto" className="text-sm font-semibold hover:underline">{l.customerName ?? l.title}</Link>
                  <span dir="auto" className="line-clamp-2 text-xs text-muted">{l.title}</span>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-sm">{egp(l.value)}</span>
                    <span className={`badge !text-[11px] ${l.score >= 70 ? "bg-good-soft text-good" : l.score >= 45 ? "bg-warn-soft text-warn" : "bg-soft text-muted"}`}>{d.score} {l.score}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-muted">{d.source[l.source as keyof Dict["sales"]["source"]] ?? l.source}</span>
                    {l.atRisk && <span className="badge !text-[11px] bg-bad-soft text-bad">{d.quiet}</span>}
                  </div>
                  {canManage && (
                    <label className="sr-only" htmlFor={`mv-${l.id}`}>{d.stage}</label>
                  )}
                  {canManage && (
                    <select id={`mv-${l.id}`} className="input !py-1 !text-xs" value={l.stage} onChange={(e) => move(l, e.target.value as Stage)}>
                      {STAGES.map((x) => <option key={x} value={x}>{d.stages[x]}</option>)}
                    </select>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="font-semibold">{d.due}</h2>
          {dash.due.length === 0 ? <p className="text-sm text-muted">{d.noDue}</p> : dash.due.map((x) => (
            <Link key={x.id} href={`/${locale}/app/sales/${x.id}`} className="flex justify-between gap-3 border-b border-line py-2 text-sm last:border-0 hover:underline"><span dir="auto">{x.title}</span><span className="shrink-0 text-muted">{x.nextAction} · {x.nextActionAt}</span></Link>
          ))}
        </section>
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="font-semibold">{d.atRisk}</h2>
          {dash.atRisk.length === 0 ? <p className="text-sm text-muted">{d.noRisk}</p> : dash.atRisk.map((x) => (
            <Link key={x.id} href={`/${locale}/app/sales/${x.id}`} className="flex justify-between gap-3 border-b border-line py-2 text-sm last:border-0 hover:underline"><span dir="auto">{x.title}</span><span className="shrink-0">{egp(x.value)}</span></Link>
          ))}
        </section>
        {tax && (
          <section className="card flex flex-col gap-3 p-5">
            <h2 className="font-semibold">{d.tax}</h2>
            <p className="text-xs text-muted">{d.taxHelp}</p>
            {canTax ? (
              <form className="flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); setTaxSaved(false); const j = await post("/api/sales/tax", { ...tax, rate: tax.rate === null || Number.isNaN(tax.rate) ? null : tax.rate }, "PUT"); if (j) { setTax(j.tax); setTaxSaved(true); } }}>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tax.enabled} onChange={(e) => setTax({ ...tax, enabled: e.target.checked })} />{d.taxOn}</label>
                <div className="flex gap-3">
                  <label className="flex flex-1 flex-col gap-1 text-xs">{d.taxLabel}<input className="input !py-1.5 !text-sm" value={tax.label} maxLength={30} onChange={(e) => setTax({ ...tax, label: e.target.value })} /></label>
                  <label className="flex w-28 flex-col gap-1 text-xs">{d.taxRate}<input className="input !py-1.5 !text-sm" inputMode="decimal" value={tax.rate ?? ""} onChange={(e) => setTax({ ...tax, rate: e.target.value === "" ? null : Number(e.target.value) })} /></label>
                </div>
                <div className="flex items-center gap-3"><button className="btn btn-ghost !min-h-9">{d.save}</button>{taxSaved && <span role="status" className="text-sm text-good">{d.saved}</span>}</div>
              </form>
            ) : <p className="text-sm">{tax.enabled ? `${tax.label} ${tax.rate}%` : "—"} <span className="text-xs text-muted">· {d.taxReadOnly}</span></p>}
          </section>
        )}
      </div>

      {showNew && (
        <div role="dialog" aria-modal="true" aria-labelledby="nl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setShowNew(false)}>
          <form className="card flex w-full max-w-md flex-col gap-3 p-6" onClick={(e) => e.stopPropagation()} onSubmit={createLead}>
            <h2 id="nl" className="font-semibold">{d.newLead}</h2>
            <label className="flex flex-col gap-1 text-sm">{d.customerName}<input className="input" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">{d.phone}<input dir="ltr" className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-sm">{d.email}<input dir="ltr" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            </div>
            <label className="flex flex-col gap-1 text-sm">{d.deal}<input className="input" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-sm">{d.value}<input className="input" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
            <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={() => setShowNew(false)}>{d.cancel}</button><button className="btn btn-primary">{d.create}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
