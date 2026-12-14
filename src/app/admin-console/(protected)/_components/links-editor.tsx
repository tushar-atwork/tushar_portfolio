"use client";

import { useState } from "react";
import { SocialIcon } from "@/components/social-icon";
import { detectSocialIcon, ICON_IMAGE_MAX, SOCIAL_ICONS } from "@/lib/site/social";

export type LinkRow = { label: string; url: string; icon?: string; iconImage?: string };

const SIZE = 64;

/** Any picture (PNG, JPG, SVG, WebP) becomes a small square PNG in the browser. */
async function toIcon(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const w = image.naturalWidth || SIZE;
    const h = image.naturalHeight || SIZE;
    const scale = SIZE / Math.max(w, h);
    canvas.getContext("2d")!.drawImage(image, (SIZE - w * scale) / 2, (SIZE - h * scale) / 2, w * scale, h * scale);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LinksEditor({ id, value, onChange }: { id: string; value: string; onChange: (next: string) => void }) {
  const rows = JSON.parse(value) as LinkRow[];
  const [error, setError] = useState("");
  const update = (index: number, patch: Partial<LinkRow>) => onChange(JSON.stringify(rows.map((r, i) => (i === index ? { ...r, ...patch } : r))));

  async function upload(index: number, file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const iconImage = await toIcon(file);
      if (iconImage.length > ICON_IMAGE_MAX) return setError("That picture is too detailed for an icon. Try a simpler one.");
      update(index, { icon: "custom", iconImage });
    } catch {
      setError("That file could not be read as a picture.");
    }
  }

  return (
    <div id={id} className="links-editor">
      {rows.map((row, i) => {
        const detected = detectSocialIcon(row.url);
        return (
          <fieldset key={i}>
            <legend><SocialIcon link={row} /> {row.label || `Link ${i + 1}`}</legend>
            <label htmlFor={`${id}-${i}-label`}>Label</label>
            <input id={`${id}-${i}-label`} value={row.label} maxLength={200} onChange={(e) => update(i, { label: e.target.value })} />
            <label htmlFor={`${id}-${i}-url`}>Address</label>
            <input id={`${id}-${i}-url`} type="url" placeholder="https://" value={row.url} onChange={(e) => update(i, { url: e.target.value })} />
            <label htmlFor={`${id}-${i}-icon`}>Icon</label>
            <select id={`${id}-${i}-icon`} value={row.icon ?? "auto"} onChange={(e) => update(i, { icon: e.target.value })}>
              <option value="auto">Auto-detect ({detected ? SOCIAL_ICONS[detected] : "no icon, text only"})</option>
              {Object.entries(SOCIAL_ICONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              <option value="custom">My own picture</option>
              <option value="none">No icon, text only</option>
            </select>
            {row.icon === "custom" && (
              <>
                <label htmlFor={`${id}-${i}-file`}>{row.iconImage ? "Replace picture" : "Choose picture"}</label>
                <input id={`${id}-${i}-file`} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={(e) => void upload(i, e.target.files?.[0])} />
              </>
            )}
            <button type="button" className="danger" onClick={() => onChange(JSON.stringify(rows.filter((_, n) => n !== i)))}>Remove link</button>
          </fieldset>
        );
      })}
      {error && <p className="field-error" role="alert">{error}</p>}
      {rows.length < 12 && <button type="button" onClick={() => onChange(JSON.stringify([...rows, { label: "", url: "" }]))}>Add link</button>}
      <small className="muted">Save the profile to apply your changes.</small>
    </div>
  );
}
