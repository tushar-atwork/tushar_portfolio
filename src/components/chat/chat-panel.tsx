"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ContactForm } from "@/components/contact-form";
import { parseFocusAction, applyFocusAction, type FocusAction } from "@/lib/universe/actions";
import type { ChatMode } from "./chat-launcher";

type Turn = { role: "user" | "assistant"; content: string; draft?: string; focus?: FocusAction };

const MAX_INPUT = 500;
const ERRORS: Record<number, string> = {
  429: "You've reached the limit for now. Please try again later.",
  503: "The assistant isn't available right now. You can use the contact form instead.",
  502: "The assistant had a problem. Please try again.",
};

const GREETING: Turn = {
  role: "assistant",
  content: "Hi! Ask me about Tushar's projects, skills or experience. I can also take you to a section or help you write him a message.",
};

export function ChatPanel({ mode, onClose }: { mode: ChatMode; onClose: () => void }) {
  const id = useId();
  const [turns, setTurns] = useState<Turn[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [turns, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const next = [...turns, { role: "user" as const, content: text }];
    setTurns(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      // Only plain role/content pairs go to the server (never drafts or actions).
      const messages = next.slice(1).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }), credentials: "same-origin" });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; actions?: unknown[]; draft?: { message?: unknown } | null; message?: string };
      if (!res.ok || typeof data.reply !== "string") {
        setError(data.message && res.status !== 429 ? data.message : (ERRORS[res.status] ?? "Something went wrong. Please try again."));
        return;
      }
      // The browser re-validates everything the server sent; unknown actions are dropped.
      const focus = (data.actions ?? []).map(parseFocusAction).find((a): a is FocusAction => a !== null);
      const draft = data.draft && typeof data.draft.message === "string" ? data.draft.message.slice(0, 4000) : undefined;
      if (focus && mode === "universe") applyFocusAction(focus);
      setTurns((t) => [...t, { role: "assistant", content: data.reply!, ...(draft ? { draft } : {}), ...(focus && mode === "site" ? { focus } : {}) }]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div role="dialog" aria-modal="false" aria-labelledby={`${id}-t`} className="chat-panel" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="chat-head">
        <h2 id={`${id}-t`}>Ask about Tushar</h2>
        <button type="button" className="button button-secondary" onClick={onClose}>Close</button>
      </div>
      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions">
        {turns.map((t, i) => (
          <div key={i} className={`chat-turn chat-${t.role}`}>
            <span className="sr-only">{t.role === "user" ? "You: " : "Assistant: "}</span>
            <p style={{ whiteSpace: "pre-wrap" }}>{t.content}</p>
            {t.focus && t.focus.nodeId && <p><Link href={`/universe#${t.focus.nodeId}`}>Show this in the 3D universe</Link></p>}
            {t.draft && (
              <div className="chat-draft">
                <p className="muted">Draft only. Add your name and email, review it, and press Send. Nothing has been sent.</p>
                <ContactForm initial={{ message: t.draft }} />
              </div>
            )}
          </div>
        ))}
        {busy && <p className="muted" role="status">Thinking…</p>}
      </div>
      <p role="alert" className="field-error">{error}</p>
      <form onSubmit={send} className="chat-form">
        <label htmlFor={`${id}-in`} className="sr-only">Your question</label>
        <textarea id={`${id}-in`} ref={inputRef} rows={2} maxLength={MAX_INPUT} value={input} placeholder="Ask a question…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
        <button type="submit" className="button" disabled={busy || !input.trim()}>Send</button>
      </form>
      <p className="muted chat-note">AI answers can be wrong. Conversations are not saved.</p>
    </div>
  );
}
