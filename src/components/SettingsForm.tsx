"use client";
import { useState } from "react";
import type { Dict } from "@/lib/i18n/types";
import type { CsSettings } from "@/lib/data/types";

export function SettingsForm({ initial, d, f, canEdit }: { initial: CsSettings; d: Dict["cs"]; f: Dict["form"]; canEdit: boolean }) {
  const [s, setS] = useState(initial);
  const [keywords, setKeywords] = useState(initial.escalationKeywords.join(", "));
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof CsSettings>(k: K, v: CsSettings[K]) => { setS({ ...s, [k]: v }); setState("idle"); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving"); setError(null);
    const body = { ...s, escalationKeywords: keywords.split(/[,،\n]/).map((k) => k.trim()).filter(Boolean) };
    const r = await fetch("/api/cs/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "Couldn't save"); setState("idle"); return; }
    setS(j.settings); setKeywords(j.settings.escalationKeywords.join(", ")); setState("saved");
  }

  const field = "flex flex-col gap-1.5 text-sm";
  return (
    <form onSubmit={save} className="card flex flex-col gap-4 p-5">
      <h2 className="font-semibold">{d.settings}</h2>
      {!canEdit && <p className="rounded-xl bg-soft px-3 py-2 text-xs text-muted">{f.readOnly}</p>}
      <fieldset disabled={!canEdit || state === "saving"} className="flex flex-col gap-4">
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
          <label className={field}>{d.name}<input className="input" value={s.agentName} maxLength={40} required onChange={(e) => set("agentName", e.target.value)} /></label>
          <label className={field}>{d.hours}<input className="input" value={s.workingHours} maxLength={120} onChange={(e) => set("workingHours", e.target.value)} /></label>
        </div>
        <label className={field}>{d.personality}<input className="input" value={s.personality} maxLength={300} required onChange={(e) => set("personality", e.target.value)} /></label>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1.5">{d.languages}</legend>
          <div className="flex gap-4">
            {(["ar", "en"] as const).map((l) => (
              <label key={l} className="flex items-center gap-2">
                <input type="checkbox" checked={s.languages.includes(l)} onChange={(e) => set("languages", e.target.checked ? [...s.languages, l] : s.languages.filter((x) => x !== l))} />
                {l === "ar" ? f.arabic : f.english}
              </label>
            ))}
          </div>
        </fieldset>
        <label className={field}>{f.welcomeAr}<textarea dir="rtl" rows={3} className="input" value={s.welcomeMessage.ar} maxLength={400} required onChange={(e) => set("welcomeMessage", { ...s.welcomeMessage, ar: e.target.value })} /></label>
        <label className={field}>{f.welcomeEn}<textarea dir="ltr" rows={3} className="input" value={s.welcomeMessage.en} maxLength={400} required onChange={(e) => set("welcomeMessage", { ...s.welcomeMessage, en: e.target.value })} /></label>
        <label className={field}>{d.escalation}<textarea rows={3} className="input" value={keywords} onChange={(e) => { setKeywords(e.target.value); setState("idle"); }} /><span className="text-xs text-muted">{f.keywordsHelp}</span></label>
        <label className={field}>{d.instructions}<textarea rows={3} className="input" value={s.responseInstructions} maxLength={1500} onChange={(e) => set("responseInstructions", e.target.value)} /><span className="text-xs text-muted">{f.instructionsHelp}</span></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {canEdit && (
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" disabled={state === "saving"}>{state === "saving" ? f.saving : f.save}</button>
          {state === "saved" && <span role="status" className="text-sm text-good">{f.saved}</span>}
        </div>
      )}
    </form>
  );
}
