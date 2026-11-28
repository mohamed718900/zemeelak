"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Dict } from "@/lib/i18n/types";

type Doc = { id: string; title: string; status: "processing" | "ready" | "failed"; approved: boolean; sizeBytes: number; chunkCount: number; error: string | null; createdAt: string };

export function KnowledgeBase({ d, locale }: { d: Dict["kb"]; locale: string }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [confirm, setConfirm] = useState<Doc | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dateFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short" });

  const load = useCallback(async () => {
    const r = await fetch("/api/knowledge", { cache: "no-store" });
    if (r.ok) setDocs((await r.json()).documents);
    else setError((await r.json().catch(() => ({}))).error ?? "Couldn't load documents");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null); setUploading(true);
    for (const f of Array.from(files)) {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch("/api/knowledge", { method: "POST", body: fd });
      if (!r.ok) setError(`${f.name}: ${(await r.json().catch(() => ({}))).error ?? r.statusText}`);
    }
    setUploading(false);
    if (input.current) input.current.value = "";
    load();
  }

  async function act(doc: Doc, method: "PATCH" | "DELETE", body?: object) {
    setBusy(doc.id); setError(null);
    const r = await fetch(`/api/knowledge/${doc.id}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Something went wrong");
    setBusy(null); setConfirm(null);
    load();
  }

  const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
  const pending = docs?.filter((x) => x.status === "ready" && !x.approved).length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-[20px] border-2 border-dashed px-6 py-10 text-center ${drag ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}>
        <input ref={input} type="file" multiple className="sr-only" accept=".pdf,.docx,.xlsx,.csv,.txt,.md" onChange={(e) => upload(e.target.files)} disabled={uploading} />
        {uploading ? <span className="flex items-center gap-2 font-semibold"><span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-primary" />{d.uploading}</span>
          : <span className="text-[15px]"><span className="font-semibold text-accent-text">{d.choose}</span> {d.drop}</span>}
        <span className="text-xs text-muted">{d.types}</span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      {pending > 0 && <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">{d.pending}: {pending}</p>}

      <div className="card overflow-x-auto">
        {docs === null ? <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-soft" />)}</div>
          : docs.length === 0 ? <p className="p-8 text-center text-sm text-muted">{d.empty}</p> : (
          <table className="w-full border-collapse text-sm">
            <thead><tr className="text-xs text-muted">
              <th className="px-4 py-3 text-start font-medium">{d.name}</th><th className="px-4 py-3 text-start font-medium">{d.status}</th>
              <th className="px-4 py-3 text-start font-medium">{d.use}</th><th className="px-4 py-3" />
            </tr></thead>
            <tbody>
              {docs.map((doc) => (
                <tr key={doc.id} className="border-t border-line align-top">
                  <td className="px-4 py-3"><div dir="auto" className="font-medium">{doc.title}</div><div className="text-xs text-muted">{kb(doc.sizeBytes || 1)} · {dateFmt.format(new Date(doc.createdAt))}{doc.chunkCount ? ` · ${doc.chunkCount} ${d.sections}` : ""}</div></td>
                  <td className="px-4 py-3">
                    <span className={`badge ${doc.status === "ready" ? "bg-good-soft text-good" : doc.status === "failed" ? "bg-bad-soft text-bad" : "bg-soft text-muted"}`}>{d[doc.status]}</span>
                    {doc.error && <div className="mt-1 max-w-xs text-xs text-bad">{doc.error}</div>}
                  </td>
                  <td className="px-4 py-3">{doc.approved ? <span className="badge bg-accent-soft text-accent-text">{d.approved}</span> : <span className="text-xs text-muted">—</span>}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {doc.status === "ready" && (doc.approved
                        ? <button type="button" className="btn btn-ghost !min-h-8 !text-xs" disabled={busy === doc.id} onClick={() => act(doc, "PATCH", { approved: false })}>{d.unapprove}</button>
                        : <button type="button" className="btn btn-primary !min-h-8 !text-xs" disabled={busy === doc.id} onClick={() => act(doc, "PATCH", { approved: true })}>{d.approve}</button>)}
                      <button type="button" className="btn btn-ghost !min-h-8 !text-xs text-bad" disabled={busy === doc.id} onClick={() => setConfirm(doc)}>{d.del}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {confirm && (
        <div role="dialog" aria-modal="true" aria-labelledby="del-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setConfirm(null)}>
          <div className="card flex w-full max-w-sm flex-col gap-4 p-6" onClick={(e) => e.stopPropagation()}>
            <h2 id="del-title" dir="auto" className="font-semibold">{confirm.title}</h2>
            <p className="text-sm text-muted">{d.confirmDelete}</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)}>{d.cancel}</button>
              <button type="button" className="btn bg-bad text-white" disabled={busy === confirm.id} onClick={() => act(confirm, "DELETE")}>{d.del}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
