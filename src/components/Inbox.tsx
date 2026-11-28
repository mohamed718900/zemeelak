"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dict } from "@/lib/i18n/types";

type Status = "active_ai" | "waiting_human" | "active_human" | "resolved";
type Item = {
  id: string; ref: string; status: Status; priority: "low" | "normal" | "high"; channel: string; unreadForAgents: number; intent: string | null; updatedAt: string;
  customer: { name: string | null; email: string | null; phone: string | null }; assignee: string | null;
  lastMessage: { body: string; sender: string; createdAt: string } | null;
};
type Msg = { id: string; sender: "customer" | "ai" | "agent" | "system"; authorId: string | null; body: string; sources: string[]; createdAt: string };
type Thread = {
  conversation: Item & { assignedTo: string | null };
  customer: { name: string | null; email: string | null; phone: string | null } | null;
  messages: Msg[];
  members: { userId: string; displayName: string }[];
};

const FILTERS: ("all" | Status)[] = ["all", "waiting_human", "active_ai", "active_human", "resolved"];
const TONE: Record<Status, string> = { waiting_human: "bg-warn-soft text-warn", active_ai: "bg-accent-soft text-accent-text", active_human: "bg-soft text-ink", resolved: "bg-good-soft text-good" };

export function Inbox({ d, locale, userId, canAssign, canReply, deliveryFailed }: { d: Dict["inbox"]; locale: string; userId: string; canAssign: boolean; canReply: boolean; deliveryFailed: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [listError, setListError] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fmt = useMemo(() => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }), [locale]);

  const loadList = useCallback(async () => {
    try {
      const p = new URLSearchParams();
      if (filter !== "all") p.set("status", filter);
      if (q.trim()) p.set("q", q.trim());
      const r = await fetch(`/api/conversations?${p}`, { cache: "no-store" });
      if (r.status === 401) { window.location.href = `/${locale}/login`; return; }
      if (!r.ok) throw new Error();
      setItems((await r.json()).conversations);
      setListError(false);
    } catch { setListError(true); }
  }, [filter, q, locale]);

  const loadThread = useCallback(async (id: string) => {
    const r = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
    if (r.ok) setThread(await r.json());
  }, []);

  useEffect(() => { const h = setTimeout(loadList, q ? 250 : 0); return () => clearTimeout(h); }, [loadList, q]);
  useEffect(() => {
    const id = setInterval(() => { loadList(); if (sel) loadThread(sel); }, 4000);
    return () => clearInterval(id);
  }, [loadList, loadThread, sel]);
  useEffect(() => { if (sel) { setThread(null); loadThread(sel); } }, [sel, loadThread]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [thread?.messages.length]);

  async function act(fn: () => Promise<Response>) {
    setBusy(true); setErr(null);
    try {
      const r = await fn();
      if (!r.ok) { const j = await r.json().catch(() => ({})); setErr(j.error ?? d.sendError); return false; }
      if (sel) await loadThread(sel);
      await loadList();
      return true;
    } catch { setErr(d.sendError); return false; } finally { setBusy(false); }
  }

  const send = async () => {
    if (!sel || !draft.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/conversations/${sel}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: draft }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error ?? d.sendError); return; }
      setDraft("");
      if (j.delivery && !j.delivery.ok) setErr(`${deliveryFailed} ${j.delivery.error}`);
      await loadThread(sel); await loadList();
    } catch { setErr(d.sendError); } finally { setBusy(false); }
  };
  const patch = (body: object) => sel && act(() => fetch(`/api/conversations/${sel}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

  const c = thread?.conversation;
  const nameOf = (i: { customer: { name: string | null; email: string | null; phone: string | null } | null; ref: string }) => i.customer?.name || i.customer?.email || i.customer?.phone || i.ref;
  const label = (s: Status) => d[s];

  return (
    <div className="flex min-h-[calc(100vh-160px)] flex-wrap gap-4">
      <section className="card flex max-h-[calc(100vh-160px)] min-w-0 flex-[1_1_300px] flex-col overflow-hidden md:max-w-[360px]">
        <div className="flex flex-col gap-2.5 border-b border-line p-3.5">
          <label htmlFor="inbox-q" className="sr-only">{d.search}</label>
          <input id="inbox-q" className="input" placeholder={d.search} value={q} onChange={(e) => setQ(e.target.value)} />
          <div role="group" aria-label="Filter" className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={`rounded-full border px-3 py-1 text-xs ${filter === f ? "border-primary bg-primary text-on-primary" : "border-line"}`}>{f === "all" ? d.all : label(f)}</button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {listError && <p role="alert" className="p-4 text-sm text-bad">{d.loadError}</p>}
          {items === null && !listError && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-soft" />)}</div>}
          {items?.length === 0 && <p className="p-6 text-center text-sm leading-relaxed text-muted">{filter === "all" && !q ? d.empty : d.noMatch}</p>}
          {items?.map((i) => (
            <button key={i.id} type="button" onClick={() => setSel(i.id)}
              className={`flex w-full flex-col gap-1.5 border-b border-line px-4 py-3 text-start ${sel === i.id ? "bg-soft" : "hover:bg-soft"} border-s-[3px] ${sel === i.id ? "border-s-accent" : "border-s-transparent"}`}>
              <span className="flex w-full justify-between gap-2"><span className={`text-sm ${i.unreadForAgents ? "font-bold" : "font-medium"}`}>{nameOf(i)}</span><span className="text-xs text-muted">{fmt.format(new Date(i.updatedAt))}</span></span>
              <span dir="auto" className="w-full truncate text-[13px] text-muted">{i.lastMessage?.body}</span>
              <span className="flex flex-wrap items-center gap-1.5">
                <span className={`badge !text-[11px] ${TONE[i.status]}`}>{label(i.status)}</span>
                {i.priority === "high" && <span className="text-[11px] font-semibold text-bad">{d.priority.high}</span>}
                {i.assignee && <span className="text-[11px] text-muted">· {i.assignee}</span>}
                {i.unreadForAgents > 0 && <span className="ms-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-on-primary">{i.unreadForAgents}</span>}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="card flex max-h-[calc(100vh-160px)] min-w-0 flex-[2_1_460px] flex-col overflow-hidden">
        {!sel ? <p className="m-auto p-8 text-sm text-muted">{d.pick}</p> : !thread ? <div className="m-auto h-6 w-6 animate-spin rounded-full border-2 border-line border-t-primary" /> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <div className="flex flex-col"><span className="text-lg font-semibold">{nameOf({ customer: thread.customer, ref: c!.ref })}</span><span className="text-xs text-muted">{d.ref} {c!.ref} · {c!.channel === "whatsapp" ? "WhatsApp" : c!.channel === "web" ? (locale === "ar" ? "دردشة الموقع" : "Website chat") : c!.channel}</span></div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge ${TONE[c!.status]}`}>{label(c!.status)}</span>
                {canAssign && (
                  <label className="flex items-center gap-1.5 text-xs text-muted">{d.assign}
                    <select className="input !w-auto !py-1.5 !text-sm" value={c!.assignedTo ?? ""} disabled={busy} onChange={(e) => patch({ assignedTo: e.target.value || null })}>
                      <option value="">{d.unassigned}</option>
                      {thread.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
                    </select>
                  </label>
                )}
                {canReply && (
                  <button type="button" className="btn btn-ghost !min-h-9" disabled={busy} onClick={() => patch({ status: c!.status === "resolved" ? "active_human" : "resolved" })}>
                    {c!.status === "resolved" ? d.reopen : d.resolve}
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-bg p-5">
              {thread.messages.map((m) => {
                const mine = m.sender === "agent" || m.sender === "ai";
                const who = m.sender === "customer" ? nameOf({ customer: thread.customer, ref: c!.ref }) : m.sender === "ai" ? d.ai : m.sender === "system" ? d.system : m.authorId === userId ? d.you : thread.members.find((x) => x.userId === m.authorId)?.displayName ?? "";
                return (
                  <div key={m.id} className={`flex max-w-[75%] flex-col gap-1 ${m.sender === "system" ? "self-center" : mine ? "self-end items-end" : "self-start"}`}>
                    <span className="text-[11px] text-muted">{who} · {fmt.format(new Date(m.createdAt))}</span>
                    <div dir="auto" className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.sender === "customer" ? "border border-line bg-surface" : m.sender === "ai" ? "bg-accent-soft" : m.sender === "agent" ? "bg-primary text-on-primary" : "bg-soft text-muted text-xs"}`}>{m.body}</div>
                    {m.sources.length > 0 && <span className="text-[11px] text-muted">{m.sources.join(", ")}</span>}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
            {canReply && (
              <form className="flex items-end gap-2 border-t border-line p-3.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <label htmlFor="reply" className="sr-only">{d.reply}</label>
                <textarea id="reply" rows={2} className="input resize-none" placeholder={d.reply} value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                <button className="btn btn-primary !min-h-11" disabled={busy || !draft.trim()}>{busy ? d.sending : d.send}</button>
              </form>
            )}
            {err && <p role="alert" className="px-4 pb-3 text-xs text-bad">{err}</p>}
          </>
        )}
      </section>

      {thread && (
        <aside className="card flex h-fit min-w-0 flex-[1_1_240px] flex-col gap-2 p-4 text-sm md:max-w-[300px]">
          <h2 className="font-semibold">{d.customer}</h2>
          <span>{thread.customer?.name ?? "—"}</span>
          <span className="text-muted">{thread.customer?.email ?? d.noEmail}</span>
          <span className="text-muted" dir="ltr">{thread.customer?.phone ?? d.noPhone}</span>
          <div className="mt-2 flex justify-between border-t border-line pt-2"><span className="text-muted">{d.intent}</span><span>{c?.intent?.replace("_", " ") ?? "—"}</span></div>
          <div className="flex justify-between"><span className="text-muted">{locale === "ar" ? "الأولوية" : "Priority"}</span><span>{d.priority[c!.priority]}</span></div>
        </aside>
      )}
    </div>
  );
}
