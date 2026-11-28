"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Msg = { id: string; sender: "customer" | "ai" | "agent" | "system"; body: string; sources: string[]; createdAt: string };
type Thread = { org: { name: string; defaultLocale: "ar" | "en" }; agentName: string; welcome: { ar: string; en: string }; status: string | null; messages: Msg[]; demo?: boolean };

const L = {
  en: { ph: "Type your message…", send: "Send", person: "Talk to a person", personMsg: "I'd like to talk to a person", online: "AI assistant · usually replies instantly", team: "Our team has this chat", error: "Message not sent. Check your connection and try again.", tooMany: "You're sending messages quickly. Please wait a moment.", from: "From", powered: "Powered by Zemeelak", demo: "Demo mode", close: "Close chat", unavailable: "Chat isn't available right now." },
  ar: { ph: "اكتب رسالتك…", send: "إرسال", person: "التحدث مع موظف", personMsg: "أريد التحدث مع موظف", online: "مساعد ذكي · يرد عادةً فورًا", team: "يتابع فريقنا هذه المحادثة", error: "لم تُرسل الرسالة. تحقق من الاتصال وحاول مجددًا.", tooMany: "أنت ترسل بسرعة، انتظر لحظة من فضلك.", from: "المصدر", powered: "مدعوم من زميلك", demo: "وضع العرض", close: "إغلاق الدردشة", unavailable: "الدردشة غير متاحة حاليًا." },
};

function getToken() {
  const k = "zm_visitor";
  try {
    let v = localStorage.getItem(k);
    if (!v || !/^[A-Za-z0-9_-]{16,64}$/.test(v)) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(k, v);
    }
    return v;
  } catch {
    return Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
  }
}

export function ChatWidget({ widgetKey, initialLang }: { widgetKey: string; initialLang?: "ar" | "en" }) {
  const [token, setToken] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<"ar" | "en">(initialLang ?? "ar");
  const endRef = useRef<HTMLDivElement>(null);
  const t = L[lang];

  useEffect(() => { setToken(getToken()); }, []);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`/api/widget/thread?widgetKey=${encodeURIComponent(widgetKey)}&token=${token}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const data: Thread = await r.json();
      setThread(data);
      setLoadFailed(false);
      if (!initialLang) setLang((prev) => (data.messages.length ? prev : data.org.defaultLocale));
    } catch {
      setLoadFailed(true);
    }
  }, [token, widgetKey, initialLang]);

  useEffect(() => {
    load();
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [thread?.messages.length]);

  async function send(text: string) {
    const body = text.trim();
    if (!body || !token || sending) return;
    setSending(true);
    setError(null);
    try {
      const r = await fetch("/api/widget/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ widgetKey, visitorToken: token, text: body.slice(0, 2000), locale: lang }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { setError(r.status === 429 ? t.tooMany : data.error || t.error); return; }
      setDraft("");
      setThread((prev) => (prev ? { ...prev, status: data.status, messages: [...prev.messages, ...data.messages] } : prev));
    } catch {
      setError(t.error);
    } finally {
      setSending(false);
    }
  }

  const dir = lang === "ar" ? "rtl" : "ltr";
  if (loadFailed && !thread) return <div dir={dir} className="p-6 text-sm text-muted">{t.unavailable}</div>;

  const human = thread?.status === "waiting_human" || thread?.status === "active_human";
  return (
    <div dir={dir} lang={lang} className={`flex h-screen flex-col overflow-hidden bg-surface text-ink ${lang === "ar" ? "[font-family:var(--font-arabic)]" : ""}`}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft font-semibold text-primary">{thread?.agentName?.[0] ?? "·"}</span>
        <div className="flex flex-1 flex-col">
          <span className="font-semibold">{thread ? `${thread.agentName} · ${thread.org.name}` : "…"}</span>
          <span className="text-xs text-muted">{human ? t.team : t.online}</span>
        </div>
        <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="rounded-full border border-line px-3 py-1 text-xs">{lang === "ar" ? "EN" : "ع"}</button>
        <button type="button" aria-label={t.close} onClick={() => window.parent?.postMessage({ type: "zemeelak:close" }, "*")} className="h-10 w-10 text-xl text-muted">×</button>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-bg p-4" aria-live="polite">
        {thread && <Bubble sender="ai" body={thread.welcome[lang]} />}
        {thread?.messages.map((m) => (
          <div key={m.id} className={`flex flex-col gap-1 ${m.sender === "customer" ? "items-end" : m.sender === "system" ? "items-stretch" : "items-start"}`}>
            <Bubble sender={m.sender} body={m.body} />
            {m.sources.length > 0 && <span className="text-[11px] text-muted">{t.from}: {m.sources.join(", ")}</span>}
          </div>
        ))}
        {sending && <div className="self-start rounded-2xl border border-line bg-surface px-4 py-2.5 text-muted" aria-label="…">•••</div>}
        <div ref={endRef} />
      </div>

      {!human && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pt-2.5">
          <button type="button" onClick={() => send(t.personMsg)} disabled={sending} className="rounded-full border border-line px-3 py-1.5 text-[13px] text-accent-text">{t.person}</button>
        </div>
      )}
      {error && <p role="alert" className="px-4 pt-2 text-xs text-bad">{error}</p>}
      <form className="flex gap-2 p-3.5" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <label htmlFor="zm-msg" className="sr-only">{t.ph}</label>
        <input id="zm-msg" className="input !rounded-full" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder={t.ph} autoComplete="off" />
        <button type="submit" disabled={sending || !draft.trim()} className="btn btn-primary">{t.send}</button>
      </form>
      <div className="pb-2.5 text-center text-[11px] text-muted">{t.powered}{thread?.demo ? ` · ${t.demo}` : ""}</div>
    </div>
  );
}

function Bubble({ sender, body }: { sender: Msg["sender"]; body: string }) {
  const cls =
    sender === "customer" ? "bg-primary text-on-primary max-w-[82%]" :
    sender === "system" ? "bg-accent-soft text-accent-text w-full" :
    sender === "agent" ? "bg-surface border border-accent max-w-[82%]" :
    "bg-surface border border-line max-w-[82%]";
  return <div dir="auto" className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${cls}`}>{body}</div>;
}
