"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AUDIO_SLOTS, cloudAudioUrl, localSoundUrl, maxAudioBytes, SOUND_LABELS, type AudioSlot, type StoredAudio } from "@/lib/sound/catalog";

type Props = { initial: Partial<Record<AudioSlot, StoredAudio>>; csrfToken: string; cloudName: string | null };
type Ticket = { uploadUrl: string; fields: Record<string, string>; message?: string };

/** Upload, replace, listen to and remove the site's sounds. */
export function AudioManager({ initial, csrfToken, cloudName }: Props) {
  const router = useRouter();
  const [audio, setAudio] = useState(initial);
  const [busy, setBusy] = useState<AudioSlot | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const call = async <T,>(method: "POST" | "PUT", body: unknown): Promise<T> => {
    const res = await fetch("/api/admin/media/audio", {
      method, credentials: "same-origin",
      headers: { "x-csrf-token": csrfToken, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) throw new Error(data.message ?? "The request failed.");
    return data;
  };

  async function run(slot: AudioSlot, action: () => Promise<string>) {
    setBusy(slot);
    setMessage(null);
    try {
      setMessage({ kind: "ok", text: await action() });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Network error. Please try again." });
    } finally {
      setBusy(null);
    }
  }

  const upload = (slot: AudioSlot, file: File) => run(slot, async () => {
    if (file.size > maxAudioBytes(slot)) throw new Error(`The file must be ${Math.round(maxAudioBytes(slot) / 1024)} KB or smaller.`);
    const ticket = await call<Ticket>("POST", {});
    const form = new FormData();
    for (const [key, value] of Object.entries(ticket.fields)) form.set(key, value);
    form.set("file", file);
    const sent = await fetch(ticket.uploadUrl, { method: "POST", body: form });
    const result = (await sent.json().catch(() => ({}))) as { public_id?: string };
    if (!sent.ok || !result.public_id) throw new Error("The upload to Cloudinary failed.");
    const saved = await call<{ audio: StoredAudio }>("PUT", { slot, publicId: result.public_id });
    setAudio((current) => ({ ...current, [slot]: saved.audio }));
    return `${SOUND_LABELS[slot]} updated.`;
  });

  const remove = (slot: AudioSlot) => run(slot, async () => {
    await call("PUT", { slot, publicId: null });
    setAudio((current) => ({ ...current, [slot]: undefined }));
    return `${SOUND_LABELS[slot]} is back to the built-in file.`;
  });

  return (
    <section className="cms-form" aria-labelledby="sounds-heading">
      <h2 id="sounds-heading">Sound files</h2>
      <p role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `msg msg-${message.kind}` : "sr-only"}>{message?.text}</p>
      {!cloudName && <p role="alert">Uploads need Cloudinary to be configured.</p>}
      {AUDIO_SLOTS.map((slot) => {
        const own = audio[slot];
        return (
          <fieldset key={slot}>
            <legend>{SOUND_LABELS[slot]}</legend>
            <p>{own ? "Your uploaded file." : slot === "intro" ? "No upload: public/audio/intro.mp3 if present, otherwise the browser's voice." : "Built-in file."}</p>
            <audio controls preload="none" src={own && cloudName ? cloudAudioUrl(cloudName, own) : localSoundUrl(slot)} />
            <label htmlFor={`audio-${slot}`}>Replace (mp3, ogg or wav, up to {Math.round(maxAudioBytes(slot) / 1024)} KB)</label>
            <input id={`audio-${slot}`} type="file" accept="audio/mpeg,audio/ogg,audio/wav" disabled={!cloudName || busy !== null}
              onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(slot, file); e.target.value = ""; }} />
            {own && <button type="button" disabled={busy !== null} onClick={() => void remove(slot)}>Remove upload</button>}
            {busy === slot && <p role="status">Working…</p>}
          </fieldset>
        );
      })}
    </section>
  );
}
