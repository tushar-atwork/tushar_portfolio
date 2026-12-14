"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DISPLAY_SWITCHES, resolveDisplay, type Display } from "@/lib/assistant";
import { DEFAULT_INTRO_TEXT } from "@/lib/intro";
import { DEFAULT_ROUTINE } from "@/lib/routine";
import { AUDIO_SLOTS, SOUND_LABELS, type AudioSlot } from "@/lib/sound/catalog";
import { CHAPTER_IDS, CHAPTERS, DEFAULT_CLOSING_LINE, DEFAULT_PREP_ACTIVITIES, DEFAULT_SITE_TITLE, type StoryText } from "@/lib/story/config";

type Node = { id: string; label: string; position: [number, number, number]; color?: string; enabled: boolean };
type Settings = {
  display: Partial<Display>;
  scene: { nodes: Node[]; cameraDistance: number; cameraFov: number; starCount: number };
  seo: { siteTitle: string; description: string };
  story: StoryText;
  live: Live;
};

type Live = { introText?: string; timezone?: string; gymStartHour?: number; gymEndHour?: number; disabledSounds?: AudioSlot[] };

const cleanLive = (live: Live): Live => ({
  ...live,
  introText: live.introText?.trim() || undefined,
  timezone: live.timezone?.trim() || undefined,
});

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

export function SettingsForm({ initial, csrfToken }: { initial: Settings; csrfToken: string }) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const display = resolveDisplay(s.display);
  const setDisplay = (patch: Partial<Display>) => setS((x) => ({ ...x, display: { ...x.display, ...patch } }));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const [previewTime, setPreviewTime] = useState("19:30");

  const setNode = (i: number, patch: Partial<Node>) =>
    setS((x) => ({ ...x, scene: { ...x.scene, nodes: x.scene.nodes.map((n, k) => (k === i ? { ...n, ...patch } : n)) } }));

  const setStory = (patch: Partial<StoryText>) => setS((x) => ({ ...x, story: { ...x.story, ...patch } }));
  const setChapter = (id: (typeof CHAPTER_IDS)[number], patch: { title?: string; caption?: string }) =>
    setS((x) => ({ ...x, story: { ...x.story, chapters: { ...x.story.chapters, [id]: { ...x.story.chapters?.[id], ...patch } } } }));

  const setLive = (patch: Partial<Live>) => setS((x) => ({ ...x, live: { ...x.live, ...patch } }));
  const hour = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const toggleSound = (slot: AudioSlot, on: boolean) => {
    const off = (s.live.disabledSounds ?? []).filter((id) => id !== slot);
    setLive({ disabledSounds: on ? off : [...off, slot] });
  };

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
        body: JSON.stringify({ scene: s.scene, seo: s.seo, display, story: cleanStory(s.story), live: cleanLive(s.live) }),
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
      <nav className="jump" aria-label="Settings sections">
        <a href="#s-site">Search</a><a href="#s-display">Display</a><a href="#s-nav">Menu</a><a href="#s-story">Story</a><a href="#s-voice">Voice &amp; routine</a><a href="#s-sounds">Sounds</a>
      </nav>

      <fieldset id="s-site">
        <legend>Search and sharing</legend>
        <label htmlFor="siteTitle">Site title</label>
        <input id="siteTitle" value={s.seo.siteTitle} maxLength={200} onChange={(e) => setS({ ...s, seo: { ...s.seo, siteTitle: e.target.value } })} />
        <label htmlFor="siteDesc">Site description</label>
        <textarea id="siteDesc" rows={2} maxLength={200} value={s.seo.description} onChange={(e) => setS({ ...s, seo: { ...s.seo, description: e.target.value } })} />
      </fieldset>

      <fieldset id="s-display">
        <legend>What visitors see</legend>
        {DISPLAY_SWITCHES.map(([key, label, help]) => (
          <label key={key} className="switch">
            <input type="checkbox" checked={display[key]} onChange={(e) => setDisplay({ [key]: e.target.checked })} />
            <span>{label}<small>{help}</small></span>
          </label>
        ))}
        <p className="field-title">Story chapters shown</p>
        <div className="field-grid">
          {CHAPTER_IDS.filter((id) => id !== "wake" && id !== "contact").map((id) => (
            <label key={id}>
              <input type="checkbox" checked={!display.hiddenChapters.includes(id)}
                onChange={(e) => setDisplay({ hiddenChapters: e.target.checked ? display.hiddenChapters.filter((x) => x !== id) : [...display.hiddenChapters, id] })} /> {CHAPTERS[id].time} {CHAPTERS[id].title}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset id="s-nav">
        <legend>Menu names</legend>
        <div className="field-grid">
          {s.scene.nodes.map((n, i) => (
            <div key={n.id}>
              <label htmlFor={`nav-${n.id}`}>{n.id}</label>
              <input id={`nav-${n.id}`} value={n.label} maxLength={80} onChange={(e) => setNode(i, { label: e.target.value })} />
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset id="s-story">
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

      <fieldset id="s-voice">
        <legend>Voice introduction and daily routine</legend>
        <label htmlFor="introText">Introduction script (spoken and shown as subtitles, about 20 to 30 seconds)</label>
        <textarea id="introText" rows={5} maxLength={600} placeholder={DEFAULT_INTRO_TEXT} value={s.live.introText ?? ""} onChange={(e) => setLive({ introText: e.target.value })} />
        <label htmlFor="timezone">Your time zone</label>
        <input id="timezone" maxLength={64} placeholder={DEFAULT_ROUTINE.timezone} value={s.live.timezone ?? ""} onChange={(e) => setLive({ timezone: e.target.value })} />
        <label htmlFor="gymStart">Gym starts (hour, 0 to 23)</label>
        <input id="gymStart" type="number" min={0} max={23} placeholder={String(DEFAULT_ROUTINE.gymStartHour)} value={s.live.gymStartHour ?? ""} onChange={(e) => setLive({ gymStartHour: hour(e.target.value) })} />
        <label htmlFor="gymEnd">Gym ends (hour, 0 to 23)</label>
        <input id="gymEnd" type="number" min={0} max={23} placeholder={String(DEFAULT_ROUTINE.gymEndHour)} value={s.live.gymEndHour ?? ""} onChange={(e) => setLive({ gymEndHour: hour(e.target.value) })} />
        <label htmlFor="previewTime">Preview time</label>
        <input id="previewTime" type="time" value={previewTime} onChange={(e) => setPreviewTime(e.target.value)} />
        <p><a href={`/?previewTime=${previewTime}`} target="_blank" rel="noopener">Open the home page at this time</a> (save your changes first)</p>
      </fieldset>

      <fieldset id="s-sounds">
        <legend>Sounds switched on</legend>
        {AUDIO_SLOTS.map((slot) => (
          <label key={slot}>
            <input type="checkbox" checked={!s.live.disabledSounds?.includes(slot)} onChange={(e) => toggleSound(slot, e.target.checked)} /> {SOUND_LABELS[slot]}
          </label>
        ))}
      </fieldset>

      <div className="save-bar">
        <p role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `msg msg-${message.kind}` : "sr-only"}>{message?.text}</p>
        {issues.length > 0 && <ul className="msg msg-error" aria-label="Validation problems">{issues.map((i, n) => <li key={n}>{i.path}: {i.message}</li>)}</ul>}
        <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
      </div>
    </form>
  );
}
