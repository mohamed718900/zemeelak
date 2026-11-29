"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Dict } from "@/lib/i18n/types";
import { computeQuote, formatEGP } from "@/lib/sales/money";

type Stage = "new" | "qualified" | "quote_sent" | "negotiation" | "won" | "lost";
type Opp = { id: string; title: string; value: number; stage: Stage; score: number; scoreReason: string | null; ownerId: string | null; nextAction: string | null; nextActionAt: string | null; lostReason: string | null; source: string; conversationId: string | null };
type Quote = { id: string; number: string; status: "draft" | "sent" | "accepted" | "declined"; total: number; createdAt: string };
type Detail = {
  opportunity: Opp; customer: { name: string | null; phone: string | null; email: string | null } | null;
  activities: { id: string; kind: string; authorType: string; body: string; createdAt: string }[];
  quotes: Quote[]; messages: { id: string; sender: string; body: string }[]; members: { userId: string; displayName: string }[]; atRisk: boolean;
};
type Line = { description: string; quantity: string; unitPrice: string };
const STAGES: Stage[] = ["new", "qualified", "quote_sent", "negotiation", "won", "lost"];

export function LeadDetail({ id, d, locale, canManage, tax }: { id: string; d: Dict["sales"]; locale: "ar" | "en"; canManage: boolean; tax: { orgId: string; enabled: boolean; label: string; rate: number | null } }) {
  const [x, setX] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([{ description: "", quantity: "1", unitPrice: "" }]);
  const [validDays, setValidDays] = useState("14");
  const [qNotes, setQNotes] = useState("");
  const [showQuote, setShowQuote] = useState(false);
  const egp = (n: number) => formatEGP(n, locale);
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const load = useCallback(async () => {
    const r = await fetch(`/api/sales/leads/${id}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "Couldn't load"); return; }
    setX(j);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function call(key: string, url: string, body?: object, method = "POST") {
    setBusy(key); setError(null); setInfo(null);
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) { setError(j.error ?? "Something went wrong"); return null; }
    await load();
    return j;
  }

  const preview = useMemo(() => computeQuote(lines.filter((l) => l.description && Number(l.quantity) > 0).map((l) => ({ description: l.description, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) || 0 })), tax), [lines, tax]);

  if (error && !x) return <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>;
  if (!x) return <div className="h-60 animate-pulse rounded-2xl bg-soft" />;
  const o = x.opportunity;

  return (
    <div className="flex flex-col gap-5">
      <Link href={`/${locale}/app/sales`} className="text-sm text-accent-text">← {d.back}</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 dir="auto" className="text-2xl font-semibold">{x.customer?.name ?? o.title}</h1>
          <span dir="auto" className="text-sm text-muted">{o.title} · {d.source[o.source as keyof Dict["sales"]["source"]] ?? o.source}</span>
          <span className="text-sm text-muted" dir="ltr">{[x.customer?.phone, x.customer?.email].filter(Boolean).join(" · ")}</span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-2xl font-semibold">{egp(o.value)}</span>
          <span className={`badge ${o.score >= 70 ? "bg-good-soft text-good" : o.score >= 45 ? "bg-warn-soft text-warn" : "bg-soft text-muted"}`}>{d.score} {o.score}/100</span>
          {x.atRisk && <span className="badge bg-bad-soft text-bad">{d.quiet}</span>}
        </div>
      </div>
      {o.scoreReason && <p className="text-sm text-muted">{o.scoreReason.replace(/^AI: /, "✦ ")}</p>}
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      {info && <p role="status" className="rounded-xl bg-good-soft px-4 py-3 text-sm text-good">{info}</p>}

      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <section className="card flex flex-col gap-3 p-5">
          <label className="flex flex-col gap-1 text-sm">{d.stage}
            <select className="input" disabled={!canManage || busy === "stage"} value={o.stage} onChange={async (e) => {
              const stage = e.target.value as Stage; let lostReason: string | undefined;
              if (stage === "lost") { lostReason = window.prompt(d.lostReason) ?? undefined; if (!lostReason) return; }
              await call("stage", `/api/sales/leads/${o.id}/stage`, { stage, lostReason });
            }}>
              {STAGES.map((s) => <option key={s} value={s}>{d.stages[s]}</option>)}
            </select>
          </label>
          {o.lostReason && <p className="text-xs text-muted">{d.lostReason} {o.lostReason}</p>}
          <form className="flex flex-col gap-3" onSubmit={async (e) => {
            e.preventDefault(); const f = new FormData(e.currentTarget);
            await call("save", `/api/sales/leads/${o.id}`, { value: Number(f.get("value")), ownerId: (f.get("ownerId") as string) || null, nextAction: (f.get("nextAction") as string) || null, nextActionAt: (f.get("nextActionAt") as string) || null }, "PATCH");
          }}>
            <fieldset disabled={!canManage} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">{d.value}<input name="value" className="input" inputMode="decimal" defaultValue={o.value} /></label>
              <label className="flex flex-col gap-1 text-sm">{d.owner}
                <select name="ownerId" className="input" defaultValue={o.ownerId ?? ""}><option value="">{d.unassigned}</option>{x.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}</select>
              </label>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <label className="flex flex-col gap-1 text-sm">{d.nextAction}<input name="nextAction" className="input" maxLength={200} defaultValue={o.nextAction ?? ""} /></label>
                <label className="flex flex-col gap-1 text-sm">{d.nextDate}<input name="nextActionAt" type="date" className="input" defaultValue={o.nextActionAt ?? ""} /></label>
              </div>
              {canManage && <button className="btn btn-ghost self-start" disabled={busy === "save"}>{d.save}</button>}
            </fieldset>
          </form>
          {canManage && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              {(["score", "summary", "followup"] as const).map((a) => (
                <button key={a} type="button" className="btn btn-ghost !min-h-9 !text-xs" disabled={!!busy || (a === "followup" && !o.conversationId)}
                  onClick={async () => { const j = await call(a, `/api/sales/leads/${o.id}/ai`, { action: a }); if (j && a === "followup") setInfo(d.followupQueued); }}>
                  {busy === a ? d.aiBusy : a === "score" ? d.aiScore : a === "summary" ? d.aiSummary : d.aiFollowup}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">{d.history}</h2>
          <ul className="flex max-h-80 flex-col gap-2.5 overflow-y-auto">
            {x.activities.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 border-b border-line pb-2 text-sm last:border-0">
                <span className={`text-[11px] ${a.authorType === "ai" ? "text-accent-text" : "text-muted"}`}>{a.authorType === "ai" ? "✦ AI" : ""} {fmt.format(new Date(a.createdAt))}</span>
                <span dir="auto" className="whitespace-pre-wrap leading-relaxed">{a.body}</span>
              </li>
            ))}
          </ul>
          {canManage && (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await call("note", `/api/sales/leads/${o.id}/notes`, { text: note })) setNote(""); }}>
              <label htmlFor="note" className="sr-only">{d.addNote}</label>
              <input id="note" className="input" placeholder={d.addNote} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-ghost" disabled={!note.trim() || busy === "note"}>{d.noteBtn}</button>
            </form>
          )}
        </section>

        {x.messages.length > 0 && (
          <section className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><h2 className="font-semibold">{d.chat}</h2><Link href={`/${locale}/app/inbox`} className="text-xs text-accent-text">{d.openInbox}</Link></div>
            <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
              {x.messages.map((m) => <div key={m.id} dir="auto" className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender === "customer" ? "self-start border border-line" : m.sender === "system" ? "self-center bg-soft text-xs text-muted" : "self-end bg-accent-soft"}`}>{m.body}</div>)}
            </div>
          </section>
        )}
      </div>

      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between"><h2 className="font-semibold">{d.quotes}</h2>{canManage && !showQuote && <button type="button" className="btn btn-primary !min-h-9" onClick={() => setShowQuote(true)}>{d.newQuote}</button>}</div>
        {x.quotes.map((q) => (
          <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
            <span className="font-medium">{q.number} · {egp(q.total)}</span>
            <span className={`badge ${q.status === "accepted" ? "bg-good-soft text-good" : q.status === "declined" ? "bg-bad-soft text-bad" : q.status === "sent" ? "bg-accent-soft text-accent-text" : "bg-soft text-muted"}`}>{d[q.status]}</span>
            <div className="flex gap-2">
              <Link href={`/${locale}/app/sales/quotes/${q.id}`} className="btn btn-ghost !min-h-8 !text-xs">{d.print}</Link>
              {canManage && q.status === "draft" && <button type="button" className="btn btn-primary !min-h-8 !text-xs" disabled={!!busy} onClick={async () => { const j = await call(q.id, `/api/sales/quotes/${q.id}/send`); if (j?.delivery && !j.delivery.ok) setError(`${d.notDelivered} ${j.delivery.error}`); }}>{d.send}</button>}
              {canManage && q.status === "sent" && (
                <>
                  <button type="button" className="btn btn-ghost !min-h-8 !text-xs" disabled={!!busy} onClick={() => call(q.id, `/api/sales/quotes/${q.id}/outcome`, { status: "accepted" })}>{d.markAccepted}</button>
                  <button type="button" className="btn btn-ghost !min-h-8 !text-xs" disabled={!!busy} onClick={() => call(q.id, `/api/sales/quotes/${q.id}/outcome`, { status: "declined" })}>{d.markDeclined}</button>
                </>
              )}
            </div>
          </div>
        ))}
        {showQuote && (
          <form className="flex flex-col gap-3 rounded-2xl bg-soft p-4" onSubmit={async (e) => {
            e.preventDefault();
            const body = { lines: lines.filter((l) => l.description).map((l) => ({ description: l.description, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })), validDays: Number(validDays), notes: qNotes || undefined };
            if (await call("quote", `/api/sales/leads/${o.id}/quotes`, body)) { setShowQuote(false); setLines([{ description: "", quantity: "1", unitPrice: "" }]); setQNotes(""); }
          }}>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_80px_130px_auto] items-end gap-2">
                <label className="flex flex-col gap-1 text-xs">{d.item}<input className="input !py-1.5 !text-sm" required value={l.description} onChange={(e) => setLines(lines.map((x2, j) => j === i ? { ...x2, description: e.target.value } : x2))} /></label>
                <label className="flex flex-col gap-1 text-xs">{d.qty}<input className="input !py-1.5 !text-sm" inputMode="decimal" required value={l.quantity} onChange={(e) => setLines(lines.map((x2, j) => j === i ? { ...x2, quantity: e.target.value } : x2))} /></label>
                <label className="flex flex-col gap-1 text-xs">{d.price}<input className="input !py-1.5 !text-sm" inputMode="decimal" required value={l.unitPrice} onChange={(e) => setLines(lines.map((x2, j) => j === i ? { ...x2, unitPrice: e.target.value } : x2))} /></label>
                <button type="button" className="btn btn-ghost !min-h-9 !text-xs" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}>{d.remove}</button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost self-start !min-h-8 !text-xs" onClick={() => setLines([...lines, { description: "", quantity: "1", unitPrice: "" }])}>+ {d.addLine}</button>
            <div className="flex flex-col items-end gap-0.5 text-sm">
              <span>{d.subtotal}: {egp(preview.subtotal)}</span>
              {preview.taxRate != null ? <span>{preview.taxLabel} {preview.taxRate}%: {egp(preview.tax)}</span> : <span className="text-xs text-muted">{d.noTax}</span>}
              <span className="text-base font-semibold">{d.total}: {egp(preview.total)}</span>
            </div>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <label className="flex flex-col gap-1 text-xs">{d.validDays}<input className="input !py-1.5 !text-sm" inputMode="numeric" value={validDays} onChange={(e) => setValidDays(e.target.value)} /></label>
              <label className="flex flex-col gap-1 text-xs">{d.notes}<input className="input !py-1.5 !text-sm" maxLength={1000} value={qNotes} onChange={(e) => setQNotes(e.target.value)} /></label>
            </div>
            <div className="flex gap-2"><button className="btn btn-primary" disabled={busy === "quote"}>{d.saveQuote}</button><button type="button" className="btn btn-ghost" onClick={() => setShowQuote(false)}>{d.cancel}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
