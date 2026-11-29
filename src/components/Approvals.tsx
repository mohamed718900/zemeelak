"use client";
import { useCallback, useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n/types";

type A = { id: string; employee: string; kind: string; title: string; payload: { text?: string; opportunityId?: string }; status: "pending" | "approved" | "rejected"; result: string | null; createdAt: string; decidedAt: string | null };

export function Approvals({ d, names, locale }: { d: Dict["appr"]; names: Record<string, string>; locale: string }) {
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [list, setList] = useState<A[] | null>(null);
  const [canDecide, setCanDecide] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const load = useCallback(async () => {
    const r = await fetch(`/api/approvals${tab === "pending" ? "?status=pending" : ""}`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    setCanDecide(j.canDecide);
    setList(tab === "pending" ? j.approvals : j.approvals.filter((a: A) => a.status !== "pending"));
  }, [tab]);
  useEffect(() => { setList(null); load(); }, [load]);

  async function decide(a: A, decision: "approve" | "reject") {
    setBusy(a.id); setError(null);
    const text = drafts[a.id];
    const r = await fetch(`/api/approvals/${a.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, ...(decision === "approve" && text ? { text } : {}) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error ?? "Something went wrong");
    else if (j.delivery && !j.delivery.ok) setError(j.delivery.error);
    setBusy(null); load();
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-2">
        {(["pending", "history"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={`rounded-full border px-4 py-1.5 text-sm ${tab === t ? "border-primary bg-primary text-on-primary" : "border-line"}`}>{d[t]}</button>
        ))}
      </div>
      {!canDecide && list && <p className="text-sm text-muted">{d.readOnly}</p>}
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      {list === null ? <div className="h-32 animate-pulse rounded-2xl bg-soft" />
        : list.length === 0 ? <p className="card p-8 text-center text-sm text-muted">{tab === "pending" ? d.empty : d.emptyHistory}</p>
        : list.map((a) => (
          <div key={a.id} className="card flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 dir="auto" className="font-semibold">{a.title}</h2>
              <span className="text-xs text-muted">{d.by} {names[a.employee] ?? a.employee} · {fmt.format(new Date(a.createdAt))}</span>
            </div>
            {a.status === "pending" && canDecide ? (
              <>
                <label className="flex flex-col gap-1.5 text-xs text-muted">{d.edit}
                  <textarea dir="auto" rows={3} className="input text-sm text-ink" value={drafts[a.id] ?? a.payload.text ?? ""} onChange={(e) => setDrafts({ ...drafts, [a.id]: e.target.value })} />
                </label>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy === a.id} onClick={() => decide(a, "approve")}>{d.approve}</button>
                  <button type="button" className="btn btn-ghost" disabled={busy === a.id} onClick={() => decide(a, "reject")}>{d.reject}</button>
                </div>
              </>
            ) : (
              <>
                <p dir="auto" className="rounded-xl bg-soft px-4 py-3 text-sm leading-relaxed">{a.payload.text}</p>
                {a.status !== "pending" && <span className={`text-sm font-medium ${a.status === "approved" ? "text-good" : "text-muted"}`}>{a.status === "approved" ? d.approved : d.rejected}{a.result ? ` · ${a.result}` : ""}</span>}
              </>
            )}
          </div>
        ))}
    </div>
  );
}
