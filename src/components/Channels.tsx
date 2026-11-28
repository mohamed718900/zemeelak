"use client";
import { useCallback, useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n/types";

type Ch = { channel: "web" | "whatsapp" | "instagram" | "email"; status: "not_connected" | "sandbox" | "live" | "error"; available: boolean; config: Record<string, string>; lastError: string | null };
const TONE = { live: "bg-good-soft text-good", sandbox: "bg-warn-soft text-warn", error: "bg-bad-soft text-bad", not_connected: "bg-soft text-muted" };

export function Channels({ d, statusLabels, canManage, webhookUrl, demo }: { d: Dict["integ"]; statusLabels: Dict["channelStatus"]; canManage: boolean; webhookUrl: string; demo: boolean }) {
  const [chs, setChs] = useState<Ch[] | null>(null);
  const [form, setForm] = useState({ phoneNumberId: "", wabaId: "", accessToken: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/integrations", { cache: "no-store" });
    if (r.ok) setChs((await r.json()).channels);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const r = await fetch("/api/integrations/whatsapp", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(j.error ?? "Couldn't connect"); load(); return; }
    setForm({ phoneNumberId: "", wabaId: "", accessToken: "" });
    load();
  }
  async function disconnect() {
    setBusy(true);
    await fetch("/api/integrations/whatsapp", { method: "DELETE" });
    setBusy(false); setConfirm(false); load();
  }

  if (!chs) return <div className="h-40 animate-pulse rounded-2xl bg-soft" />;
  const title = (c: Ch["channel"]) => d[c];

  return (
    <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
      {chs.map((c) => (
        <section key={c.channel} className={`card flex flex-col gap-3 p-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{title(c.channel)}</h2>
            <span className={`badge ${TONE[c.status]}`}>{statusLabels[c.status]}</span>
          </div>
          {c.channel === "web" && <p className="text-sm text-muted">{d.webHelp}</p>}
          {!c.available && <p className="text-sm leading-relaxed text-muted">{d.notYet}</p>}
          {c.lastError && c.status !== "not_connected" && <p className="rounded-xl bg-bad-soft px-3 py-2 text-xs text-bad">{d.lastError}: {c.lastError}</p>}

          {c.channel === "whatsapp" && c.status === "live" && (
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between border-b border-line pb-2"><span className="text-muted">{d.connectedAs}</span><span dir="ltr">{c.config.displayPhone} · {c.config.verifiedName}</span></div>
              {canManage && <button type="button" className="btn btn-ghost self-start" onClick={() => setConfirm(true)}>{d.disconnect}</button>}
            </div>
          )}

          {c.channel === "whatsapp" && c.status !== "live" && (canManage ? (
            <form onSubmit={connect} className="flex flex-col gap-3">
              <p className="text-sm leading-relaxed text-muted">{d.waHelp}</p>
              <label className="flex flex-col gap-1.5 text-sm">{d.phoneId}<input dir="ltr" inputMode="numeric" className="input" required value={form.phoneNumberId} onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value })} /></label>
              <label className="flex flex-col gap-1.5 text-sm">{d.wabaId}<input dir="ltr" inputMode="numeric" className="input" required value={form.wabaId} onChange={(e) => setForm({ ...form, wabaId: e.target.value })} /></label>
              <label className="flex flex-col gap-1.5 text-sm">{d.token}<input dir="ltr" type="password" autoComplete="off" className="input" required value={form.accessToken} onChange={(e) => setForm({ ...form, accessToken: e.target.value })} /><span className="text-xs text-muted">{d.tokenHelp}</span></label>
              {error && <p role="alert" className="text-sm text-bad">{error}</p>}
              <button className="btn btn-primary self-start" disabled={busy}>{busy ? d.connecting : d.connect}</button>
              {demo && <p className="text-xs text-warn">{d.demoNote}</p>}
              <p className="text-xs leading-relaxed text-muted">{d.serverNote} <code dir="ltr" className="break-all rounded bg-soft px-1.5 py-0.5">{webhookUrl}</code></p>
            </form>
          ) : <p className="text-sm text-muted">{d.readOnly}</p>)}
        </section>
      ))}

      {confirm && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setConfirm(false)}>
          <div className="card flex w-full max-w-sm flex-col gap-4 p-6" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm">{d.confirmDisconnect}</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>{d.cancel}</button>
              <button type="button" className="btn bg-bad text-white" disabled={busy} onClick={disconnect}>{d.disconnect}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
