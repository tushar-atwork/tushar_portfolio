"use client";

/**
 * Everything cinematic that sits on top of the 3D story: the badge that opens it,
 * the act title cards, the desk screen the camera zooms into, the finale that
 * grows into the portfolio, and auto play. Loaded only when the 3D scene runs.
 */
import { useEffect, useRef, useState } from "react";
import type { Display } from "@/lib/assistant";
import type { ChapterId } from "@/lib/story/config";
import { storyStore } from "@/lib/story/store";
import { hangBadge } from "./badge-swing";
import { DeskScreen, type ScreenData } from "./desk-screen";

const ACTS: Partial<Record<ChapterId, [string, string, string]>> = {
  commute: ["02", "The Builder", "Desk, code and experiments."],
  gym: ["03", "Off the Clock", "The day is not over yet."],
  contact: ["04", "Lights Out", "One last thing before sleep."],
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (v: number, from: number, to: number) => clamp((v - from) / (to - from));

/** How far through its chapter the desk screen is open. */
const zoomAt = (f: number) => Math.min(ramp(f, 0.3, 0.42), 1 - ramp(f, 0.9, 0.98));

export default function Cinema({ ids, screen, display }: { ids: ChapterId[]; screen: ScreenData; display: Display }) {
  const desk = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const acts = ids.flatMap((id, i) => (display.titleCards && ACTS[id] ? [{ id, index: i, act: ACTS[id] }] : []));

  // One loop drives everything that follows the scroll position.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    const skills = ids.indexOf("skills");
    let frame = 0, last = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const story = storyStore.current;

      const f = skills < 0 ? -1 : story - skills;
      const z = f > 0 && f < 1 ? zoomAt(f) : 0;
      const el = desk.current;
      if (el) {
        if (z > 0) {
          const full = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
          const from = storyStore.screen ?? full;
          const t = still ? 1 : z * z * (3 - 2 * z);
          const mix = (a: number, b: number) => a + (b - a) * t;
          el.style.display = "block";
          el.style.opacity = String(clamp(z * 2.5));
          el.style.transform = `translate(${mix(from.x, 0)}px, ${mix(from.y, 0)}px) scale(${mix(from.w / full.w, 1)}, ${mix(from.h / full.h, 1)})`;
          const p = Math.round(ramp(f, 0.4, 0.9) * 400) / 400;
          if (p !== last) setProgress((last = p));
        } else el.style.display = "none";
      }
      root.toggleAttribute("data-screen", z > 0.3);

      acts.forEach(({ index }, i) => {
        const card = cards.current[i];
        // Peaks just before the chapter starts, so arriving by shortcut shows the chapter itself.
        const opacity = clamp((0.09 - Math.abs(story - (index - 0.09))) / 0.05);
        if (card) { card.style.opacity = String(opacity); card.style.visibility = opacity > 0 ? "visible" : "hidden"; }
      });

      const finale = document.getElementById("portfolio");
      if (finale) {
        const grown = clamp((window.innerHeight - finale.getBoundingClientRect().top) / window.innerHeight);
        finale.style.setProperty("--grow", still ? "1" : grown.toFixed(3));
        setEnded(grown > 0.8);
      }
    };
    tick();
    return () => { cancelAnimationFrame(frame); root.removeAttribute("data-screen"); };
    // `acts` is derived from `ids`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  // The opening badge: scroll zooms into it, dragging swings it, a click turns it over.
  useEffect(() => {
    const opening = document.querySelector<HTMLElement>(".opening");
    const badge = opening?.querySelector<HTMLElement>(".badge");
    if (!opening || !badge) return;
    const swing = hangBadge(badge);
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const rect = opening.getBoundingClientRect();
      if (rect.bottom <= 0) return;
      opening.style.setProperty("--p", clamp(-rect.top / Math.max(1, rect.height - window.innerHeight)).toFixed(3));
      swing.step();
    };
    tick();
    return () => { cancelAnimationFrame(frame); swing.destroy(); };
  }, []);

  // Auto play: scroll at a reading pace until the portfolio, or until the visitor takes over.
  useEffect(() => {
    if (!playing) return;
    let frame = 0, before = performance.now(), y = window.scrollY;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const finale = document.getElementById("portfolio");
      const end = finale ? finale.getBoundingClientRect().top + window.scrollY - (document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0) : document.documentElement.scrollHeight - window.innerHeight;
      y = Math.min(end, y + window.innerHeight * 0.3 * dt);
      window.scrollTo(0, y);
      if (y >= end) setPlaying(false);
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const stop = (e: Event) => { if (!(e.target instanceof Element && e.target.closest(".playback"))) setPlaying(false); };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const name of events) window.addEventListener(name, stop, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      for (const name of events) window.removeEventListener(name, stop);
    };
  }, [playing]);

  const skip = () => { setPlaying(false); document.getElementById("portfolio")?.scrollIntoView(); };
  const replay = () => { window.scrollTo(0, 0); setPlaying(true); };

  return (
    <>
      {display.deskScreen && <DeskScreen ref={desk} data={screen} p={progress} />}
      {acts.map(({ id, act: [number, title, line] }, i) => (
        <div key={id} ref={(el) => { cards.current[i] = el; }} className="act-card" aria-hidden="true">
          <p className="act-number">{number}</p>
          <p className="act-title">{title}</p>
          <p className="act-line">{line}</p>
        </div>
      ))}
      {display.playback && <div className="playback">
        {ended
          ? <button type="button" onClick={replay}>↻ Replay</button>
          : (
            <>
              <button type="button" onClick={() => setPlaying(!playing)}>{playing ? "❚❚ Pause" : "▶ Auto play"}</button>
              <button type="button" onClick={skip}>Skip to portfolio →</button>
            </>
          )}
      </div>}
    </>
  );
}
