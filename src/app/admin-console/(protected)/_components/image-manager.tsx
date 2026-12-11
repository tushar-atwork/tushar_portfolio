"use client";

import { useRef, useState } from "react";
import { cloudinaryImageUrl } from "@/lib/media/url";
import { ALLOWED_MIME, MAX_BYTES, MEDIA_TARGETS, type ImageItem, type MediaTarget } from "@/lib/media/targets";

type Row = ImageItem & { key: string };
type Props = { target: MediaTarget; id?: string; initial: ImageItem[]; csrfToken: string; cloudName: string | null };

let counter = 0;
const toRow = (i: ImageItem): Row => ({ ...i, key: `${i.publicId}-${counter++}` });

export function ImageManager({ target, id, initial, csrfToken, cloudName }: Props) {
  const cfg = MEDIA_TARGETS[target];
  const [rows, setRows] = useState<Row[]>(() => initial.map(toRow));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!cloudName) {
    return <section aria-label={cfg.label}><h2>{cfg.label}</h2><p role="note" className="msg msg-error">Media is not configured (Cloudinary environment variables are missing).</p></section>;
  }

  const patch = (key: string, p: Partial<Row>) => { setDirty(true); setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x))); };
  const move = (i: number, d: -1 | 1) => setRows((r) => { const n = [...r]; const j = i + d; if (j < 0 || j >= n.length) return r; [n[i], n[j]] = [n[j]!, n[i]!]; setDirty(true); return n; });
  const remove = (key: string) => { if (window.confirm("Remove this image? It is deleted from Cloudinary when you save.")) { setDirty(true); setRows((r) => r.filter((x) => x.key !== key)); } };

  async function post(url: string, method: string, body: unknown) {
    const res = await fetch(url, { method, headers: { "x-csrf-token": csrfToken, "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    return { res, data: (await res.json().catch(() => ({}))) as Record<string, unknown> & { message?: string; issues?: Array<{ path: string; message: string }> } };
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setMessage(null);
    const room = cfg.max - rows.length;
    const list = Array.from(files).slice(0, Math.max(0, cfg.single ? 1 : room));
    if (list.length === 0) return setMessage({ kind: "error", text: `At most ${cfg.max} image(s). Remove one first.` });
    for (const f of list) {
      if (!(ALLOWED_MIME as readonly string[]).includes(f.type)) return setMessage({ kind: "error", text: `${f.name}: use JPEG, PNG, WebP, AVIF or GIF.` });
      if (f.size > MAX_BYTES) return setMessage({ kind: "error", text: `${f.name}: larger than 10 MB.` });
    }
    setBusy(true);
    try {
      const added: Row[] = [];
      for (const file of list) {
        const { res, data } = await post("/api/admin/media/sign", "POST", { target });
        if (!res.ok) throw new Error(res.status === 429 ? "Too many uploads. Please wait a few minutes." : data.message ?? "Could not start the upload.");
        const t = data as unknown as { uploadUrl: string; fields: Record<string, string> };
        const form = new FormData();
        for (const [k, v] of Object.entries(t.fields)) form.append(k, v);
        form.append("file", file);
        const up = await fetch(t.uploadUrl, { method: "POST", body: form });
        const out = (await up.json().catch(() => ({}))) as { public_id?: string; error?: { message?: string } };
        if (!up.ok || !out.public_id) throw new Error(out.error?.message ?? "Upload to Cloudinary failed.");
        added.push(toRow({ publicId: out.public_id, alt: "" }));
      }
      setRows((r) => (cfg.single ? added : [...r, ...added]));
      setDirty(true);
      setMessage({ kind: "ok", text: "Uploaded. Add alt text, then save images." });
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Upload failed." });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onSave() {
    setBusy(true);
    setMessage(null);
    try {
      const { res, data } = await post("/api/admin/media/images", "PUT", {
        target, ...(id ? { id } : {}),
        images: rows.map((r) => ({ publicId: r.publicId, alt: r.alt, ...(r.caption ? { caption: r.caption } : {}) })),
      });
      if (!res.ok) {
        const detail = data.issues?.map((i) => i.message).join(" ") ?? "";
        return setMessage({ kind: "error", text: `${data.message ?? "Saving failed."} ${detail}`.trim() });
      }
      setDirty(false);
      setMessage({ kind: "ok", text: "Images saved." });
    } catch {
      setMessage({ kind: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={cfg.label} className="cms-form">
      <h2>{cfg.label}</h2>
      <p role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `msg msg-${message.kind}` : "sr-only"}>{message?.text}</p>
      {rows.length === 0 && <p className="muted">No images yet.</p>}
      <ul className="image-list">
        {rows.map((r, i) => {
          const src = cloudinaryImageUrl(cloudName, r.publicId, { width: 240 });
          return (
            <li key={r.key}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src && <img src={src} alt={r.alt} width={120} height={90} style={{ objectFit: "cover" }} />}
              <div>
                <label htmlFor={`alt-${r.key}`}>Alt text{cfg.altRequired ? " *" : ""}</label>
                <input id={`alt-${r.key}`} value={r.alt} maxLength={300} onChange={(e) => patch(r.key, { alt: e.target.value })} />
                <label htmlFor={`cap-${r.key}`}>Caption</label>
                <input id={`cap-${r.key}`} value={r.caption ?? ""} maxLength={300} onChange={(e) => patch(r.key, { caption: e.target.value })} />
                <div className="actions">
                  {!cfg.single && <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move image ${i + 1} up`}>Up</button>}
                  {!cfg.single && <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move image ${i + 1} down`}>Down</button>}
                  <button type="button" className="danger" onClick={() => remove(r.key)}>Remove</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <label className="file-label" htmlFor={`file-${target}`}>Add {cfg.single ? "image" : "images"} (JPEG, PNG, WebP, AVIF, GIF; max 10 MB)</label>
        <input ref={fileRef} id={`file-${target}`} type="file" accept={ALLOWED_MIME.join(",")} multiple={!cfg.single} disabled={busy} onChange={(e) => onFiles(e.target.files)} />
        <button type="button" onClick={onSave} disabled={busy || !dirty}>{busy ? "Working…" : "Save images"}</button>
      </div>
    </section>
  );
}
