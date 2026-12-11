"use client";

import { useState } from "react";

export function SessionActions({ csrfToken, loginHref }: { csrfToken: string; loginHref: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(path: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(path, { method: "POST", headers: { "x-csrf-token": csrfToken }, credentials: "same-origin" });
      if (res.ok) window.location.assign(loginHref);
      else setError("The request failed. Please reload and try again.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={busy} onClick={() => post("/api/admin/auth/logout")}>Sign out</button>{" "}
      <button
        type="button"
        disabled={busy}
        onClick={() => post("/api/admin/auth/revoke-all", "Sign out of every session, including this one?")}
      >
        Revoke all sessions
      </button>
      <p role="alert" aria-live="polite">{error}</p>
    </div>
  );
}