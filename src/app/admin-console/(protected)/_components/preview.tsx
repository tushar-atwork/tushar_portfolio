import type { FieldSpec } from "@/lib/cms/entities";

/** Read-only draft preview. Shows only the public fields, never admin notes. */
export function Preview({ fields, values, status, title }: {
  fields: FieldSpec[]; values: Record<string, unknown>; status: "draft" | "published"; title: string;
}) {
  const shown = fields.filter((f) => f.key !== "adminNotes" && f.kind !== "boolean" || f.key === "featured" || f.key === "current");
  return (
    <article>
      <p role="note" className={`msg ${status === "draft" ? "msg-error" : "msg-ok"}`}>
        {status === "draft" ? "Draft preview. This is NOT public." : "Published. This content is public."}
      </p>
      <h1>{title}</h1>
      <dl>
        {shown.map((f) => {
          const v = values[f.key];
          if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) return null;
          return (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>
                {Array.isArray(v)
                  ? v.map((x, i) => <span key={i} className="chip">{typeof x === "object" ? `${(x as { label?: string }).label} (${(x as { url?: string }).url})` : String(x)}</span>)
                  : typeof v === "object"
                    ? Object.values(v as Record<string, unknown>).filter((x) => typeof x === "string" && x).join(" · ")
                    : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
