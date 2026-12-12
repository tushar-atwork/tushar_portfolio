"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHAPTER_IDS, CHAPTERS, DEFAULT_CLOSING_LINE, DEFAULT_PREP_ACTIVITIES, DEFAULT_SITE_TITLE, type StoryText } from "@/lib/story/config";

type Node = { id: string; label: string; position: [number, number, number]; color?: string; enabled: boolean };
type Settings = {
  defaultTheme: string;
  scene: { nodes: Node[]; cameraDistance: number; cameraFov: number; starCount: number };
  seo: { siteTitle: string; description: string };
  chat: {
    enabled: boolean; maxInputChars: number; maxOutputTokens: number; historyLimit: number;
    perIpPerHour: number; dailyRequestBudget: number; dailyTokenBudget: number;
  };
  story: StoryText;
};

/** Blank inputs are left out, so the built-in defaults apply to them. */
function cleanStory(story: StoryText): StoryText {
  const text = (v: string | undefined) => v?.trim() || undefined;
  const chapters = Object.fromEntries(
    Object.entries(story.chapters ?? {})
      .map(([id, c]) => [id, { title: text(c?.title), caption: text(c?.caption) }] as const)
      .filter(([, c]) => c.title || c.caption),
  );
  const prep = (story.prepActivities ?? []).map((a) => a.trim()).filter(Boolean);
  return {
    siteTitle: text(story.siteTitle),
    closingLine: text(story.closingLine),
    prepActivities: prep.length ? prep : undefined,
    chapters,
  };
}

const CHAT_FIELDS: Array<[keyof Settings["chat"], string]> = [
  ["maxInputChars", "Max input characters"], ["maxOutputTokens", "Max output tokens"], ["historyLimit", "History messages kept"],
  ["perIpPerHour", "Requests per IP per hour"], ["dailyRequestBudget", "Daily request budget"], ["dailyTokenBudget", "Daily token budget"],
];

export function SettingsForm({ initial, csrfToken }: { initial: Settings; csrfToken: string }) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);

  const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const setNode = (i: number, patch: Partial<Node>) =>
    setS((x) => ({ ...x, scene: { ...x.scene, nodes: x.scene.nodes.map((n, k) => (k === i ? { ...n, ...patch } : n)) } }));

  const setStory = (patch: Partial<StoryText>) => setS((x) => ({ ...x, story: { ...x.story, ...patch } }));
  const setChapter = (id: (typeof CHAPTER_IDS)[number], patch: { title?: string; caption?: string }) =>
    setS((x) => ({ ...x, story: { ...x.story, chapters: { ...x.story.chapters, [id]: { ...x.story.chapters?.[id], ...patch } } } }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const res = await fetch("/api/admin/content/settings", {
        method: "PUT",
        headers: { "x-csrf-token": csrfToken, "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ defaultTheme: s.defaultTheme, scene: s.scene, seo: s.seo, chat: s.chat, story: cleanStory(s.story) }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; issues?: Array<{ path: string; message: string }> };
      if (res.ok) {
        setMessage({ kind: "ok", text: "Settings saved." });
        router.refresh();
      } else {
        setIssues(data.issues ?? []);
        setMessage({ kind: "error", text: data.message ?? "The request failed." });
      }
    } catch {
      setMessage({ kind: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="cms-form">
      <p role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `msg msg-${message.kind}` : "sr-only"}>{message?.text}</p>
      {issues.length > 0 && <ul className="msg msg-error" aria-label="Validation problems">{issues.map((i, n) => <li key={n}>{i.path}: {i.message}</li>)}</ul>}

      <fieldset>
        <legend>Site</legend>
        <label htmlFor="theme">Default theme</label>
        <select id="theme" value={s.defaultTheme} onChange={(e) => setS({ ...s, defaultTheme: e.target.value })}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </select>
        <label htmlFor="siteTitle">Site title</label>
        <input id="siteTitle" value={s.seo.siteTitle} maxLength={200} onChange={(e) => setS({ ...s, seo: { ...s.seo, siteTitle: e.target.value } })} />
        <label htmlFor="siteDesc">Site description</label>
        <textarea id="siteDesc" rows={2} maxLength={200} value={s.seo.description} onChange={(e) => setS({ ...s, seo: { ...s.seo, description: e.target.value } })} />
      </fieldset>

      <fieldset>
        <legend>3D scene</legend>
        <label htmlFor="camDist">Camera distance</label>
        <input id="camDist" type="number" step="any" value={Number.isNaN(s.scene.cameraDistance) ? "" : s.scene.cameraDistance} onChange={(e) => setS({ ...s, scene: { ...s.scene, cameraDistance: num(e.target.value) } })} />
        <label htmlFor="camFov">Camera field of view (20 to 100)</label>
        <input id="camFov" type="number" step="any" value={Number.isNaN(s.scene.cameraFov) ? "" : s.scene.cameraFov} onChange={(e) => setS({ ...s, scene: { ...s.scene, cameraFov: num(e.target.value) } })} />
        <label htmlFor="stars">Star count (0 to 5000)</label>
        <input id="stars" type="number" value={Number.isNaN(s.scene.starCount) ? "" : s.scene.starCount} onChange={(e) => setS({ ...s, scene: { ...s.scene, starCount: num(e.target.value) } })} />
        <table>
          <caption>Nodes around the central Tushar node</caption>
          <thead><tr><th scope="col">Node</th><th scope="col">Label</th><th scope="col">On</th><th scope="col">Colour</th><th scope="col">X</th><th scope="col">Y</th><th scope="col">Z</th></tr></thead>
          <tbody>
            {s.scene.nodes.map((n, i) => (
              <tr key={n.id}>
                <th scope="row">{n.id}</th>
                <td><input aria-label={`${n.id} label`} value={n.label} onChange={(e) => setNode(i, { label: e.target.value })} /></td>
                <td><input type="checkbox" aria-label={`${n.id} enabled`} checked={n.enabled} onChange={(e) => setNode(i, { enabled: e.target.checked })} /></td>
                <td><input aria-label={`${n.id} colour`} placeholder="#aabbcc" value={n.color ?? ""} onChange={(e) => setNode(i, e.target.value ? { color: e.target.value } : { color: undefined })} /></td>
                {[0, 1, 2].map((axis) => (
                  <td key={axis}>
                    <input type="number" step="any" aria-label={`${n.id} ${"xyz"[axis]}`} value={Number.isNaN(n.position[axis]!) ? "" : n.position[axis]}
                      onChange={(e) => { const p = [...n.position] as [number, number, number]; p[axis] = num(e.target.value); setNode(i, { position: p }); }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>

      <fieldset>
        <legend>Home page story (leave a box empty to use the text shown inside it)</legend>
        <label htmlFor="storyTitle">Story title</label>
        <input id="storyTitle" maxLength={120} placeholder={DEFAULT_SITE_TITLE} value={s.story.siteTitle ?? ""} onChange={(e) => setStory({ siteTitle: e.target.value })} />
        {CHAPTER_IDS.map((id) => (
          <div className="field" key={id}>
            <label htmlFor={`story-${id}-title`}>{CHAPTERS[id].time} chapter title</label>
            <input id={`story-${id}-title`} maxLength={80} placeholder={CHAPTERS[id].title} value={s.story.chapters?.[id]?.title ?? ""} onChange={(e) => setChapter(id, { title: e.target.value })} />
            <label htmlFor={`story-${id}-caption`}>{CHAPTERS[id].time} caption</label>
            <input id={`story-${id}-caption`} maxLength={300} placeholder={CHAPTERS[id].caption} value={s.story.chapters?.[id]?.caption ?? ""} onChange={(e) => setChapter(id, { caption: e.target.value })} />
          </div>
        ))}
        <label htmlFor="storyPrep">Placement preparation activities (one per line, up to 8)</label>
        <textarea id="storyPrep" rows={4} placeholder={DEFAULT_PREP_ACTIVITIES.join("\n")} value={(s.story.prepActivities ?? []).join("\n")} onChange={(e) => setStory({ prepActivities: e.target.value.split("\n") })} />
        <label htmlFor="storyClosing">Closing line</label>
        <textarea id="storyClosing" rows={2} maxLength={300} placeholder={DEFAULT_CLOSING_LINE} value={s.story.closingLine ?? ""} onChange={(e) => setStory({ closingLine: e.target.value })} />
      </fieldset>

      <fieldset>
        <legend>Chatbot limits (private)</legend>
        <label><input type="checkbox" checked={s.chat.enabled} onChange={(e) => setS({ ...s, chat: { ...s.chat, enabled: e.target.checked } })} /> Chatbot enabled</label>
        {CHAT_FIELDS.map(([key, label]) => (
          <div className="field" key={key}>
            <label htmlFor={`chat-${key}`}>{label}</label>
            <input id={`chat-${key}`} type="number" value={Number.isNaN(s.chat[key] as number) ? "" : String(s.chat[key])} onChange={(e) => setS({ ...s, chat: { ...s.chat, [key]: num(e.target.value) } })} />
          </div>
        ))}
      </fieldset>

      <div className="actions"><button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button></div>
    </form>
  );
}
