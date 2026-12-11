"use client";

import { useId, useState } from "react";
import { CONTACT_LIMITS } from "@/lib/contact/limits";

type Fields = { name: string; email: string; message: string };
type Step = "edit" | "review" | "sent";

const FRIENDLY: Record<number, string> = {
  429: "Too many attempts. Please try again later.",
  503: "Sending is temporarily unavailable. Please try again shortly.",
  409: "This message was already sent.",
};

async function post(url: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  let data: Record<string, unknown> = {};
  try { data = (await res.json()) as Record<string, unknown>; } catch { /* non-JSON error body */ }
  return { status: res.status, data };
}

/**
 * Two-step contact form: write, then REVIEW and explicitly press Send. The server
 * issues a token for the exact reviewed text, and refuses to store anything without it.
 * The chatbot only ever pre-fills `initial`; it can never send on the visitor's behalf.
 */
export function ContactForm({ initial }: { initial?: Partial<Fields> }) {
  const id = useId();
  const [fields, setFields] = useState<Fields>({ name: initial?.name ?? "", email: initial?.email ?? "", message: initial?.message ?? "" });
  const [honeypot, setHoneypot] = useState("");
  const [step, setStep] = useState<Step>("edit");
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFields((f) => ({ ...f, [k]: e.target.value }));
    setToken(null);
  };

  async function review(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setError(null); setFieldErrors({});
    try {
      const { status, data } = await post("/api/contact/prepare", { ...fields, website: honeypot });
      if (status === 200 && typeof data.token === "string") { setToken(data.token); setStep("review"); return; }
      if (status === 422 && Array.isArray(data.issues)) {
        const next: Record<string, string> = {};
        for (const i of data.issues as Array<{ field: string; message: string }>) next[i.field] = i.message;
        setFieldErrors(next);
        setError("Please check the highlighted fields.");
      } else setError(FRIENDLY[status] ?? "Something went wrong. Please try again.");
    } catch { setError("Network error. Please try again."); } finally { setBusy(false); }
  }

  async function send() {
    if (!token) return;
    setBusy(true); setError(null);
    try {
      const { status, data } = await post("/api/contact", { ...fields, website: honeypot, token });
      if (status === 201 || status === 200) { setStep("sent"); return; }
      if (status === 400 && data.error === "confirmation_required") { setToken(null); setStep("edit"); setError("Your confirmation expired. Please review and send again."); return; }
      setError(FRIENDLY[status] ?? "Something went wrong. Please try again.");
    } catch { setError("Network error. Please try again."); } finally { setBusy(false); }
  }


  if (step === "sent") return <p role="status">Thank you. Your message was sent.</p>;

  if (step === "review") {
    return (
      <div className="contact-review">
        <h3>Review your message</h3>
        <dl>
          <dt>Name</dt><dd>{fields.name}</dd>
          <dt>Email</dt><dd>{fields.email}</dd>
          <dt>Message</dt><dd style={{ whiteSpace: "pre-wrap" }}>{fields.message}</dd>
        </dl>
        <p className="muted">Nothing is sent until you press Send.</p>
        <div className="hero-actions">
          <button type="button" className="button" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send message"}</button>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setStep("edit")}>Edit</button>
        </div>
        <p role="alert">{error}</p>
      </div>
    );
  }

  const err = (k: string) => fieldErrors[k];
  return (
    <form className="contact-form" onSubmit={review} noValidate>
      <p>
        <label htmlFor={`${id}-name`}>Your name</label>
        <input id={`${id}-name`} name="name" autoComplete="name" required maxLength={CONTACT_LIMITS.name} value={fields.name} onChange={set("name")} aria-invalid={!!err("name")} aria-describedby={err("name") ? `${id}-name-e` : undefined} />
        {err("name") && <span id={`${id}-name-e`} className="field-error">{err("name")}</span>}
      </p>
      <p>
        <label htmlFor={`${id}-email`}>Your email</label>
        <input id={`${id}-email`} name="email" type="email" autoComplete="email" required maxLength={CONTACT_LIMITS.email} value={fields.email} onChange={set("email")} aria-invalid={!!err("email")} aria-describedby={err("email") ? `${id}-email-e` : undefined} />
        {err("email") && <span id={`${id}-email-e`} className="field-error">{err("email")}</span>}
      </p>
      <p>
        <label htmlFor={`${id}-msg`}>Message</label>
        <textarea id={`${id}-msg`} name="message" rows={5} required maxLength={CONTACT_LIMITS.messageMax} value={fields.message} onChange={set("message")} aria-invalid={!!err("message")} aria-describedby={err("message") ? `${id}-msg-e` : undefined} />
        {err("message") && <span id={`${id}-msg-e`} className="field-error">{err("message")}</span>}
      </p>
      {/* Honeypot: invisible to people and assistive tech; bots fill it. */}
      <div className="hp" aria-hidden="true">
        <label>Leave this empty<input tabIndex={-1} autoComplete="off" name="website" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} /></label>
      </div>
      <button type="submit" className="button" disabled={busy}>{busy ? "Checking…" : "Review message"}</button>
      <p role="alert">{error}</p>
    </form>
  );
}
