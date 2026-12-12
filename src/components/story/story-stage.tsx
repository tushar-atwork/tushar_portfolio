"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import type { ChapterId } from "@/lib/story/config";
import { projectAt, storyAt } from "@/lib/story/progress";
import { storyStore } from "@/lib/story/store";
import { decideStart, detectCapability, hasWebGL } from "@/lib/universe/capability";

// Three.js loads only through this import, after the page is idle and the device has been checked.
const StoryCanvas = dynamic(() => import("@/components/scene/story/StoryCanvas"), { ssr: false });

const STORAGE_KEY = "fx";

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onError(); }
  override render() { return this.state.failed ? null : this.props.children; }
}

const readPreference = (): string | null => {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
};

/**
 * Connects the page to the story: tracks which chapter is being read (2D and 3D),
 * and starts the 3D scene where the device can and should run it.
 */
export function StoryStage({ ids, projectCount }: { ids: ChapterId[]; projectCount: number }) {
  const [enabled, setEnabled] = useState<boolean | null>(null); // null: not available or not checked yet
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    const start = () => {
      const cap = detectCapability({ matchMedia: (q) => window.matchMedia(q), navigator: navigator as never, hasWebGL: () => hasWebGL() });
      if (!cap.webgl) return;
      setLowPower(cap.lowEnd || cap.smallScreen);
      const preference = readPreference();
      setEnabled(preference ? preference === "on" : decideStart(cap) === "start");
    };
    // Wait for an idle moment so the 3D code never competes with the first paint.
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, []);

  /** Turning 3D on or off changes chapter heights; keep the chapter being read where it is. */
  const setMode = useCallback((on: boolean) => {
    const root = document.documentElement;
    if ((root.dataset.fx === "on") === on) return;
    const hash = ids.find((id) => `#${id}` === window.location.hash);
    const current = document.getElementById(ids[Math.min(ids.length - 1, Math.floor(storyStore.target))] ?? "");
    const before = current?.getBoundingClientRect().top ?? 0;
    if (on) root.dataset.fx = "on";
    else delete root.dataset.fx;
    if (window.scrollY === 0) return;
    if (hash) document.getElementById(hash)?.scrollIntoView();
    else if (current) window.scrollBy(0, current.getBoundingClientRect().top - before);
  }, [ids]);

  useEffect(() => {
    setMode(!!enabled);
    const root = document.documentElement;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const header = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0;
      root.style.setProperty("--header-h", `${header}px`);
      const layer = document.querySelector<HTMLElement>(".fx-layer");
      // On narrow screens the scene covers the top of the page, so chapters begin below it.
      const covered = header + (layer && window.matchMedia("(max-width: 720px)").matches ? layer.offsetHeight : 0);
      const sections = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
      const starts = sections.map((el) => el.getBoundingClientRect().top + window.scrollY - covered);
      const story = storyAt(window.scrollY, starts, root.scrollHeight - window.innerHeight);
      storyStore.target = story;

      const index = Math.min(ids.length - 1, Math.floor(story + 0.02));
      for (const link of document.querySelectorAll<HTMLAnchorElement>(".time-rail a")) {
        const active = link.hash === `#${ids[index]}`;
        if (active && link.getAttribute("aria-current") !== "step") {
          link.setAttribute("aria-current", "step");
          const rail = link.closest("ol")!;
          rail.scrollTo({ left: link.offsetLeft - rail.clientWidth / 2 + link.offsetWidth / 2 });
        } else if (!active) link.removeAttribute("aria-current");
      }
      // Text stays pinned while the action plays, but only where it fits on screen.
      for (const el of sections) {
        const inner = el.querySelector<HTMLElement>(".chapter-inner");
        inner?.toggleAttribute("data-stick", inner.offsetHeight <= window.innerHeight - covered - 80);
      }
      if (enabled && ids[Math.floor(story)] === "work") {
        window.dispatchEvent(new CustomEvent("story:project", { detail: projectAt(story % 1, projectCount) }));
      }
    };
    const schedule = () => { frame ||= requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [enabled, ids, projectCount, setMode]);

  // While the story page is open, shortcuts land at once instead of smooth-scrolling through the day.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.story = "";
    return () => { delete root.dataset.story; delete root.dataset.fx; };
  }, []);

  if (enabled === null) return null;

  const toggle = () => {
    try { localStorage.setItem(STORAGE_KEY, enabled ? "off" : "on"); } catch { /* private mode: the choice lasts for this visit */ }
    setEnabled(!enabled);
  };

  return (
    <>
      {enabled && (
        <div className="fx-layer" aria-hidden="true">
          <Boundary onError={() => setEnabled(null)}>
            <StoryCanvas ids={ids} projectCount={projectCount} lowPower={lowPower} onContextLost={() => setEnabled(null)} />
          </Boundary>
        </div>
      )}
      <button type="button" className="fx-toggle" aria-pressed={enabled} onClick={toggle}>
        3D effects: {enabled ? "on" : "off"}
      </button>
    </>
  );
}
