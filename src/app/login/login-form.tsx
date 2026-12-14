"use client";

import { useState } from "react";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = data.get("username");
    const password = data.get("password");
    if (typeof username !== "string" || typeof password !== "string" || !username || !password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        credentials: "same-origin",
      });
      const body = (await res.json().catch(() => ({}))) as { redirectTo?: string };
      if (res.ok && body.redirectTo) {
        window.location.assign(body.redirectTo);
        return;
      }
      form.reset();
      setError(
        res.status === 429
          ? "Too many attempts. Please wait and try again."
          : res.status >= 500
            ? "Sign-in is temporarily unavailable. Please try again shortly."
            : "Incorrect username or password.",
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="cms-form">
      <label htmlFor="username">Username</label>
      <input id="username" name="username" type="text" autoComplete="username" required maxLength={64} />
      <label htmlFor="password">Password</label>
      <div className="input-row">
        <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required maxLength={256} />
        <button type="button" aria-pressed={show} aria-controls="password" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
      </div>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <p role="alert" aria-live="polite">{error}</p>
    </form>
  );
}