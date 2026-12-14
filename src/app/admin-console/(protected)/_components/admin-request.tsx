/** One authenticated admin API call. Returns the server's answer, or its message as an error. */
export async function adminRequest(csrfToken: string, method: string, path: string, body?: unknown): Promise<{ ok: boolean; message: string | undefined; issues: { path: string; message: string }[] }> {
  try {
    const file = body instanceof Blob;
    const res = await fetch(path, {
      method, credentials: "same-origin",
      headers: { "x-csrf-token": csrfToken, ...(body === undefined ? {} : { "Content-Type": file ? "application/pdf" : "application/json" }) },
      ...(body === undefined ? {} : { body: file ? body : JSON.stringify(body) }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; issues?: { path: string; message: string }[] };
    return { ok: res.ok, message: data.message ?? (res.status === 429 ? "Too many tries. Wait a few minutes." : undefined), issues: data.issues ?? [] };
  } catch {
    return { ok: false, message: "Network error. Please try again.", issues: [] };
  }
}

export type Notice = { kind: "ok" | "error"; text: string } | null;

export function NoticeLine({ notice }: { notice: Notice }) {
  return <p role={notice?.kind === "error" ? "alert" : "status"} aria-live="polite" className={notice ? `msg msg-${notice.kind}` : "sr-only"}>{notice?.text}</p>;
}
