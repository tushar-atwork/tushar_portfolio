"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AiIcon } from "./ai-icon";
import { ContactForm } from "@/components/contact-form";
import { play } from "@/lib/sound/engine";
import { parseFocusAction, type FocusAction } from "@/lib/universe/actions";
import type { AssistantText } from "@/lib/assistant";

/** Makes web addresses clickable. The server only lets published links through. */
const linked = (text: string) => text.split(/(https?:\/\/[^\s<>()[\]"']*[^\s<>()[\]"'.,;:!?])/g).map((part, i) => (i % 2
  ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
  : part));

type Turn = { role: "user" | "assistant"; content: string; draft?: string; focus?: FocusAction };

const MAX_INPUT = 500;
const ERRORS: Record<number, string> = {
  429: "You've reached the limit for now. Please try again later.",
  503: "The assistant isn't available right now. You can use the contact form instead.",
  502: "The assistant had a problem. Please try again.",
};

export function ChatPanel({ open, onClose, text: wording }: { open: boolean; onClose: () => void; text: AssistantText }) {
  const id = useId();
  const [turns, setTurns] = useState<Turn[]>(() => [{ role: "assistant", content: wording.welcome }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The assistant cannot answer at all right now (no key, or switched off). */
  const [offline, setOffline] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [turns, busy]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    play("chat-send");
    void ask([...turns, { role: "user" as const, content: text }]);
  }

  /** Sends the conversation; also used to retry after an error, without adding the question twice. */
  async function ask(next: Turn[]) {
    setTurns(next);
    setBusy(true);
    setError(null);
    setOffline(false);
    try {
      // Only plain role/content pairs go to the server (never drafts or actions).
      const messages = next.slice(1).map(({ role, content }) => ({ role, content }));
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }), credentials: "same-origin" });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; actions?: unknown[]; draft?: { message?: unknown } | null; message?: string };
      if (!res.ok || typeof data.reply !== "string") {
        setOffline(res.status === 503);
        setError(data.message && res.status !== 429 ? data.message : (ERRORS[res.status] ?? "Something went wrong. Please try again."));
        return;
      }
      // The browser re-validates everything the server sent; unknown actions are dropped.
      const focus = (data.actions ?? []).map(parseFocusAction).find((a): a is FocusAction => a !== null);
      const draft = data.draft && typeof data.draft.message === "string" ? data.draft.message.slice(0, 4000) : undefined;
      play("chat-receive");
      setTurns((t) => [...t, { role: "assistant", content: data.reply!, ...(draft ? { draft } : {}), ...(focus ? { focus } : {}) }]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const last = turns[turns.length - 1];

  return (
    <div role="dialog" aria-modal="false" aria-labelledby={`${id}-t`} className="chat-panel" hidden={!open} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="chat-head">
        <AiIcon />
        <h2 id={`${id}-t`}>{wording.buttonLabel}</h2>
        <button type="button" className="chat-close" onClick={onClose}>Close</button>
      </div>
      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions">
        {turns.map((t, i) => (
          <div key={i} className={`chat-turn chat-${t.role}`}>
            <span className="sr-only">{t.role === "user" ? "You: " : "Assistant: "}</span>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{t.role === "assistant" ? linked(t.content) : t.content}</p>
            {t.focus && t.focus.nodeId && <p><Link href={`/#${t.focus.nodeId}`}>Show me that section</Link></p>}
            {t.draft && (
              <div className="chat-draft">
                <p className="muted">Draft only. Add your name and email, review it, and press Send. Nothing has been sent.</p>
                <ContactForm initial={{ message: t.draft }} />
              </div>
            )}
          </div>
        ))}
        {turns.length === 1 && !busy && (
          <ul className="chat-suggestions" aria-label="Suggested questions">
            {wording.suggestions.map((q) => (<li key={q}><button type="button" onClick={() => { play("chat-send"); void ask([...turns, { role: "user", content: q }]); }}>{q}</button></li>))}
          </ul>
        )}
        {busy && <p className="chat-typing" role="status"><span className="sr-only">Thinking…</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></p>}
      </div>
      <div className="chat-error">
        <p role="alert" className="field-error">{error}</p>
        {error && !busy && (
          <p>
            {!offline && last?.role === "user" && <button type="button" onClick={() => void ask(turns)}>Try again</button>}
            <Link href="/#contact" onClick={onClose}>Use the contact form</Link>
          </p>
        )}
      </div>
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
