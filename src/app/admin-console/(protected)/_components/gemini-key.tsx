"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { GeminiKeyStatus } from "@/lib/data/private-docs";
import { adminRequest, NoticeLine, type Notice } from "./admin-request";

const PATH = "/api/admin/assistant/key";

export function GeminiKey({ status, csrfToken }: { status: GeminiKeyStatus; csrfToken: string }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function run(method: string, done: string, body?: unknown) {
    setBusy(true);
    setNotice(null);
    const res = await adminRequest(csrfToken, method, PATH, body);
    setNotice(res.ok ? { kind: "ok", text: res.message ?? done } : { kind: "error", text: res.message ?? "The request failed." });
    setBusy(false);
    if (res.ok && method !== "POST") { setKey(""); router.refresh(); }
  }

  const current = {
    saved: `A key ending in ${status.last4} is saved.`,
    environment: "Using the key from the server environment. A key saved here replaces it.",
    none: "No key yet, so the assistant cannot answer.",
    unreadable: "The saved key can no longer be read (the server's session secret changed). Save it again.",
  }[status.source];

  return (
    <form className="cms-form admin-panel" onSubmit={(e) => { e.preventDefault(); void run("PUT", "Key saved.", { apiKey: key.trim() }); }}>
      <h2>Google Gemini API key</h2>
      <p><span className={`badge-status ${status.source === "saved" || status.source === "environment" ? "ok" : "warn"}`}>{current}</span></p>
      <p className="muted">Create a key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>. It is stored encrypted and is never shown again.</p>
      <label htmlFor="gemini-key">{status.source === "saved" ? "Replace the key" : "Paste your key"}</label>
      <div className="input-row">
        <input id="gemini-key" type={show ? "text" : "password"} value={key} autoComplete="off" spellCheck={false} maxLength={200} onChange={(e) => setKey(e.target.value)} />
        <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
      </div>
      <NoticeLine notice={notice} />
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || key.trim().length < 20}>Save key</button>
        <button type="button" disabled={busy || status.source === "none"} onClick={() => void run("POST", "Key works.", {})}>Test connection</button>
        {(status.source === "saved" || status.source === "unreadable") && (
          <button type="button" className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove the saved key?")) void run("DELETE", "Key removed."); }}>Remove key</button>
        )}
      </div>
    </form>
  );
}
