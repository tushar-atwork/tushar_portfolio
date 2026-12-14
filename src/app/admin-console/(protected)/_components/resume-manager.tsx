"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminRequest, NoticeLine, type Notice } from "./admin-request";

const PATH = "/api/admin/media/resume";

export function ResumeManager({ info, href, csrfToken }: { info: { size: number; updatedAt: string } | null; href: string | null; csrfToken: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function run(method: "PUT" | "DELETE", done: string, file?: File) {
    setBusy(true);
    setNotice(null);
    const res = await adminRequest(csrfToken, method, PATH, file);
    setNotice(res.ok ? { kind: "ok", text: done } : { kind: "error", text: res.message ?? "The request failed." });
    setBusy(false);
    if (res.ok) router.refresh();
  }

  return (
    <section className="cms-form admin-panel" aria-labelledby="resume-current">
      <h2 id="resume-current">Current file</h2>
      <p>
        <span className={`badge-status ${href ? "ok" : "warn"}`}>
          {info ? `Your upload, ${Math.max(1, Math.round(info.size / 1024))} KB, ${info.updatedAt.slice(0, 10)}`
            : href ? "The resume.pdf shipped with the site" : "No resume: the download buttons are hidden"}
        </span>
      </p>
      {href && <p><a href={href} target="_blank" rel="noopener">Download it to check</a></p>}
      <label htmlFor="resume-file">{info ? "Replace with a new PDF" : "Upload a PDF"} (up to 4 MB)</label>
      <input id="resume-file" type="file" accept="application/pdf,.pdf" disabled={busy}
        onChange={(e) => { const file = e.target.files?.[0]; if (file) void run("PUT", "Resume updated.", file); e.target.value = ""; }} />
      {busy && <p role="status">Working…</p>}
      <NoticeLine notice={notice} />
      {info && <div className="actions"><button type="button" className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove the uploaded resume?")) void run("DELETE", "Upload removed."); }}>Remove upload</button></div>}
    </section>
  );
}
