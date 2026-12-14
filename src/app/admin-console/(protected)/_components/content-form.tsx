"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldSpec } from "@/lib/cms/entities";
import { LinksEditor, type LinkRow } from "./links-editor";

type Issue = { path: string; message: string };
type Values = Record<string, unknown>;

export type ContentFormProps = {
  fields: FieldSpec[];
  initial: Values;
  csrfToken: string;
  /** Where to send the data. */
  saveUrl: string;
  saveMethod: "POST" | "PATCH" | "PUT";
  /** Create mode: after saving, go to `${editBase}/${id}`. */
  editBase?: string;
  listHref: string;
  /** Edit mode extras. */
  status?: "draft" | "published";
  statusUrl?: string;
  deleteUrl?: string;
  previewHref?: string;
  noun: string;
};

const asString = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const asLines = (v: unknown) => (Array.isArray(v) ? v.map(String).join("\n") : "");
// Links are edited as rows; the draft holds them as JSON.
const asLinks = (v: unknown) => JSON.stringify(Array.isArray(v) ? v : []);
const toLinks = (raw: string) => (JSON.parse(raw) as LinkRow[])
  .filter((l) => l.label.trim() || l.url.trim())
  .map(({ label, url, icon, iconImage }) => ({
    label: label.trim(),
    url: url.trim(),
    ...(icon && icon !== "auto" && !(icon === "custom" && !iconImage) ? { icon } : {}),
    ...(icon === "custom" && iconImage ? { iconImage } : {}),
  }));

function toDraft(fields: FieldSpec[], initial: Values): Record<string, string | boolean> {
  const draft: Record<string, string | boolean> = {};
  for (const f of fields) {
    const v = initial[f.key];
    if (f.kind === "boolean") draft[f.key] = v === true;
    else if (f.kind === "list") draft[f.key] = asLines(v);
    else if (f.kind === "links") draft[f.key] = asLinks(v);
    else if (f.kind === "seo") {
      const seo = (v ?? {}) as { title?: string; description?: string };
      draft[`${f.key}.title`] = asString(seo.title);
      draft[`${f.key}.description`] = asString(seo.description);
    } else draft[f.key] = asString(v);
  }
  return draft;
}

function toBody(fields: FieldSpec[], draft: Record<string, string | boolean>): Values {
  const body: Values = {};
  for (const f of fields) {
    const raw = draft[f.key];
    switch (f.kind) {
      case "boolean": body[f.key] = raw === true; break;
      case "list":
        body[f.key] = String(raw).split("\n").map((s) => s.trim()).filter(Boolean);
        break;
      case "links": body[f.key] = toLinks(String(raw)); break;
      case "seo":
        body[f.key] = { title: draft[`${f.key}.title`], description: draft[`${f.key}.description`] };
        break;
      case "number": {
        const s = String(raw).trim();
        if (s !== "") body[f.key] = Number(s);
        else if (f.optional) body[f.key] = null;
        break;
      }
      default: body[f.key] = String(raw);
    }
  }
  return body;
}

export function ContentForm(props: ContentFormProps) {
  const { fields, csrfToken, saveUrl, saveMethod, listHref, noun } = props;
  const router = useRouter();
  const [draft, setDraft] = useState(() => toDraft(fields, props.initial));
  const [status, setStatus] = useState(props.status);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const dirty = useRef(false);
  const headingRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const issueFor = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of issues) map.set(i.path.split(".")[0] ?? "", i.message);
    return map;
  }, [issues]);

  function set(key: string, value: string | boolean) {
    dirty.current = true;
    setDraft((d) => ({ ...d, [key]: value }));
  }

  async function call(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "x-csrf-token": csrfToken, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      credentials: "same-origin",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; issues?: Issue[]; id?: string };
    return { res, data };
  }

  function fail(res: Response, data: { message?: string; issues?: Issue[] }) {
    setIssues(data.issues ?? []);
    setMessage({
      kind: "error",
      text: res.status === 401 || res.status === 403
        ? "Your session expired or the request was rejected. Reload the page and sign in again."
        : data.message ?? "The request failed.",
    });
    headingRef.current?.focus();
  }

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const { res, data } = await call(saveUrl, saveMethod, toBody(fields, draft));
      if (!res.ok) return fail(res, data);
      dirty.current = false;
      if (props.editBase && data.id) {
        router.push(`${props.editBase}/${data.id}`);
        return;
      }
      setMessage({ kind: "ok", text: "Saved." });
      router.refresh();
    } catch {
      setMessage({ kind: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  async function onStatus(next: "draft" | "published") {
    if (!props.statusUrl) return;
    if (dirty.current && !window.confirm("You have unsaved changes that will NOT be included. Continue?")) return;
    if (next === "published" && !window.confirm(`Publish this ${noun}? It becomes visible on the public site.`)) return;
    if (next === "draft" && !window.confirm(`Unpublish this ${noun}? It will disappear from the public site.`)) return;
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const { res, data } = await call(props.statusUrl, "POST", { status: next });
      if (!res.ok) return fail(res, data);
      setStatus(next);
      setMessage({ kind: "ok", text: next === "published" ? "Published." : "Unpublished (now a draft)." });
      router.refresh();
    } catch {
      setMessage({ kind: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!props.deleteUrl) return;
    if (!window.confirm(`Permanently delete this ${noun}? This cannot be undone.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const { res, data } = await call(props.deleteUrl, "DELETE");
      if (!res.ok) return fail(res, data);
      dirty.current = false;
      router.push(listHref);
    } catch {
      setMessage({ kind: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSave} noValidate className="cms-form">
      <p ref={headingRef} tabIndex={-1} role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `msg msg-${message.kind}` : "sr-only"}>
        {message?.text}
      </p>
      {issues.length > 0 && (
        <ul className="msg msg-error" aria-label="Validation problems">
          {issues.map((i, n) => (<li key={n}>{i.path ? `${i.path}: ` : ""}{i.message}</li>))}
        </ul>
      )}
      {status && (
        <p>Status: <strong className={`badge badge-${status}`}>{status}</strong></p>
      )}

      {fields.map((f) => {
        const id = `f-${f.key}`;
        const err = issueFor.get(f.key);
        const common = { id, name: f.key, "aria-invalid": err ? true : undefined, "aria-describedby": [f.help ? `${id}-help` : "", err ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined } as const;
        return (
          <div className="field" key={f.key}>
            {f.kind === "boolean" ? (
              <label><input type="checkbox" {...common} checked={draft[f.key] === true} onChange={(e) => set(f.key, e.target.checked)} /> {f.label}</label>
            ) : f.kind === "seo" ? (
              <fieldset>
                <legend>{f.label}</legend>
                <label htmlFor={`${id}-title`}>SEO title</label>
                <input id={`${id}-title`} maxLength={70} value={String(draft[`${f.key}.title`])} onChange={(e) => set(`${f.key}.title`, e.target.value)} />
                <label htmlFor={`${id}-desc`}>SEO description</label>
                <textarea id={`${id}-desc`} rows={2} maxLength={200} value={String(draft[`${f.key}.description`])} onChange={(e) => set(`${f.key}.description`, e.target.value)} />
              </fieldset>
            ) : (
              <>
                <label htmlFor={id}>{f.label}{f.optional ? "" : " *"}</label>
                {f.kind === "links" ? (
                  <LinksEditor id={id} value={String(draft[f.key])} onChange={(next) => set(f.key, next)} />
                ) : f.kind === "textarea" || f.kind === "list" ? (
                  <textarea {...common} rows={f.rows ?? (f.kind === "textarea" ? 4 : 4)} maxLength={f.max ?? 5000} value={String(draft[f.key])} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <input
                    {...common}
                    type={f.kind === "number" ? "number" : f.kind === "url" ? "url" : "text"}
                    inputMode={f.kind === "number" ? "numeric" : undefined}
                    value={String(draft[f.key])}
                    onChange={(e) => set(f.key, e.target.value)}
                    autoComplete="off"
                  />
                )}
              </>
            )}
            {f.kind === "list" && <small id={`${id}-help`} className="muted">One item per line.</small>}
            {f.help && f.kind !== "list" && f.kind !== "links" && <small id={`${id}-help`} className="muted">{f.help}</small>}
            {err && <small id={`${id}-err`} className="field-error">{err}</small>}
          </div>
        );
      })}

      <div className="actions">
        <button type="submit" disabled={busy}>{busy ? "Working…" : "Save"}</button>
        {props.statusUrl && status === "draft" && <button type="button" disabled={busy} onClick={() => onStatus("published")}>Publish</button>}
        {props.statusUrl && status === "published" && <button type="button" disabled={busy} onClick={() => onStatus("draft")}>Unpublish</button>}
        {props.previewHref && <Link href={props.previewHref}>Preview</Link>}
        <Link href={listHref}>Back</Link>
        {props.deleteUrl && <button type="button" className="danger" disabled={busy} onClick={onDelete}>Delete</button>}
      </div>
    </form>
  );
}
