"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n/types";

type Emp = { kind: keyof Dict["emp"]["names"]; available: boolean; hired: boolean; displayName: string };
type Data = { plan: { name: string; maxAiEmployees: number }; hiredCount: number; canManage: boolean; employees: Emp[] };
const LINKS: Partial<Record<Emp["kind"], string>> = { customer_service: "customer-service", sales: "sales" };

export function Employees({ d, locale }: { d: Dict["emp"]; locale: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Emp | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/employees", { cache: "no-store" });
    if (r.ok) setData(await r.json());
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(e: Emp, method: "POST" | "DELETE") {
    setBusy(e.kind); setError(null);
    const r = await fetch(`/api/employees/${e.kind}`, { method });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Something went wrong");
    setBusy(null); setConfirm(null); load();
  }

  if (!data) return <div className="h-60 animate-pulse rounded-2xl bg-soft" />;
  const pct = Math.min(100, (data.hiredCount / data.plan.maxAiEmployees) * 100);
  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex min-w-[260px] flex-1 flex-col gap-2">
          <span className="text-sm font-semibold">{d.plan} {data.plan.name} · {data.hiredCount} / {data.plan.maxAiEmployees} {d.used}</span>
          <div className="h-2 max-w-md rounded-full bg-soft"><div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
        </div>
        {!data.canManage && <span className="text-sm text-muted">{d.readOnly}</span>}
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(270px,1fr))]">
        {data.employees.map((e) => (
          <div key={e.kind} className={`card flex flex-col gap-3 p-5 ${e.hired ? "border-accent" : ""} ${e.available ? "" : "opacity-70"}`}>
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold">{d.names[e.kind]}</h2>
              <span className={`badge ${e.hired ? "bg-good-soft text-good" : e.available ? "bg-soft text-muted" : "bg-accent-soft text-accent-text"}`}>{e.hired ? d.hired : e.available ? "" : d.coming}</span>
            </div>
            <p className="text-sm leading-relaxed text-muted">{d.roles[e.kind]}</p>
            <div className="mt-auto flex gap-2 pt-2">
              {e.hired && LINKS[e.kind] && <Link href={`/${locale}/app/${LINKS[e.kind]}`} className="btn btn-ghost !min-h-9">{d.open}</Link>}
              {data.canManage && e.available && (e.hired
                ? <button type="button" className="btn btn-ghost !min-h-9" disabled={busy === e.kind} onClick={() => setConfirm(e)}>{d.release}</button>
                : <button type="button" className="btn btn-primary !min-h-9" disabled={busy === e.kind} onClick={() => act(e, "POST")}>{d.hire}</button>)}
            </div>
          </div>
        ))}
      </div>
      {confirm && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setConfirm(null)}>
          <div className="card flex w-full max-w-sm flex-col gap-4 p-6" onClick={(ev) => ev.stopPropagation()}>
            <h2 className="font-semibold">{d.names[confirm.kind]}</h2>
            <p className="text-sm text-muted">{d.confirmRelease}</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)}>{d.cancel}</button>
              <button type="button" className="btn bg-bad text-white" disabled={busy === confirm.kind} onClick={() => act(confirm, "DELETE")}>{d.release}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
