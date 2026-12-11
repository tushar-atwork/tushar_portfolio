"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function MessageActions({ id, status, csrfToken }: { id: string; status: string; csrfToken: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(method: "PATCH" | "DELETE", body?: unknown) {
    if (method === "DELETE" && !window.confirm("Permanently delete this message?")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/messages/${id}`, {
        method, credentials: "same-origin",
        headers: { "x-csrf-token": csrfToken, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (res.ok) router.refresh();
      else setError("The request failed. Reload and try again.");
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {status !== "read" && <button type="button" disabled={busy} onClick={() => call("PATCH", { status: "read" })}>Mark read</button>}{" "}
      {status !== "archived" && <button type="button" disabled={busy} onClick={() => call("PATCH", { status: "archived" })}>Archive</button>}{" "}
      {status !== "spam" && <button type="button" disabled={busy} onClick={() => call("PATCH", { status: "spam" })}>Spam</button>}{" "}
      {(status === "archived" || status === "spam") && <button type="button" disabled={busy} onClick={() => call("DELETE")}>Delete</button>}
      <span role="alert">{error}</span>
    </div>
  );
}
