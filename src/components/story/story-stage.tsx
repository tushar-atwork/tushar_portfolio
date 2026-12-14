"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import type { ScreenData } from "./desk-screen";
import type { ShowcaseItem } from "@/components/portfolio/types";
import type { Display } from "@/lib/assistant";
import type { PinnedChapters } from "./pin-chapters";
import type { ChapterId } from "@/lib/story/config";
import { play } from "@/lib/sound/engine";
import { projectAt, storyAt, storyEnd } from "@/lib/story/progress";
import { storyStore } from "@/lib/story/store";
import { decideStart, detectCapability, hasWebGL } from "@/lib/universe/capability";

// Three.js loads only through this import, after the page is idle and the device has been checked.
const StoryCanvas = dynamic(() => import("@/components/scene/story/StoryCanvas"), { ssr: false });

const Cinema = dynamic(() => import("./cinema"), { ssr: false });

// Story Mode off: the interactive portfolio. Never mounted at the same time as the story scene.
const Showcase = dynamic(() => import("@/components/portfolio/showcase"), { ssr: false });
// The frosted title-and-description card, in both modes.
const GlassPreview = dynamic(() => import("@/components/portfolio/glass-preview"), { ssr: false });

const STORAGE_KEY = "fx";

/** A soft wash of colour from the switch hides the change of worlds. */
function wipe(from: HTMLElement, swap: () => void) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
  const box = from.getBoundingClientRect();
  const at = `at ${box.left + box.width / 2}px ${box.top + box.height / 2}px`;
  const veil = document.createElement("div");
  veil.className = "mode-veil";
  veil.setAttribute("aria-hidden", "true");
  (document.querySelector(".neon") ?? document.body).append(veil);
  void veil.animate([{ clipPath: `circle(0 ${at})` }, { clipPath: `circle(160vmax ${at})` }], { duration: 480, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" }).finished.then(() => {
    swap();
    setTimeout(() => void veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-out", fill: "forwards" }).finished.then(() => veil.remove()), 260);
  });
}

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
export function StoryStage({ ids, projectCount, screen, display, items }: { ids: ChapterId[]; projectCount: number; screen: ScreenData; display: Display; items: ShowcaseItem[] }) {
  const [enabled, setEnabled] = useState<boolean | null>(null); // Story Mode. null: not available or not checked yet
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    const start = () => {
      const cap = detectCapability({ matchMedia: (q) => window.matchMedia(q), navigator: navigator as never, hasWebGL: () => hasWebGL() });
      if (!cap.webgl) return;
      setLowPower(cap.lowEnd || cap.smallScreen);
      const preference = readPreference();
      setEnabled(preference ? preference === "on" : display.auto3d && decideStart(cap) === "start");
    };
    // Wait for an idle moment so the 3D code never competes with the first paint.
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, [display.auto3d]);

  /**
   * Turning 3D on or off changes chapter heights, often while the visitor is
   * already reading or filling in the form. Returns the chapter to keep them on.
   */
  const setMode = useCallback((on: boolean): HTMLElement | null => {
    const root = document.documentElement;
    if ((root.dataset.fx === "on") === on) return null;
    const sections = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const middle = window.innerHeight / 2;
    const onScreen = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; };
    const across = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top <= middle && r.bottom > middle; };
    // Where they are typing, else the chapter they were linked to, else the one in the middle of the screen.
    const anchor = sections.find((el) => el.contains(document.activeElement))
      ?? sections.find((el) => `#${el.id}` === window.location.hash && onScreen(el))
      ?? (window.scrollY === 0 ? undefined : sections.find(across))
      ?? null;
    if (on) root.dataset.fx = "on";
    else delete root.dataset.fx;
    anchor?.scrollIntoView();
    return anchor;
  }, [ids]);

  useEffect(() => {
    const anchor = setMode(!!enabled);
    const root = document.documentElement;
    let frame = 0;
    let chapter: number | null = null;
    // The visitor's place in the story, so a resize or a rotation can put them back on it.
    let place: { index: number; fraction: number; start: number; length: number; width: number; height: number } | null = null;
    let resizing = false;
    // A phone's address bar resizes the window a little without moving any chapter; anything more is a jolt.
    let jolted = false;
    let restored = -1;
    const measure = () => {
      frame = 0;
      const header = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0;
      root.style.setProperty("--header-h", `${header}px`);
      const layer = document.querySelector<HTMLElement>(".fx-layer");
      // On narrow screens the scene covers the top of the page, so chapters begin below it.
      const covered = header + (layer && window.matchMedia("(max-width: 720px)").matches ? layer.offsetHeight : 0);
      // Story Mode off hides the chapters that exist only for the story.
      const shown = ids.filter((id) => document.getElementById(id)?.offsetHeight);
      const sections = shown.map((id) => document.getElementById(id)!);
      const starts = sections.map((el) => el.getBoundingClientRect().top + window.scrollY - covered);
      const end = storyEnd();
      const story = storyAt(window.scrollY, starts, end);
      // Not while the layout is changing, and not from the position a restore was clamped to.
      if (!resizing && Math.abs(window.scrollY - restored) > 2) {
        const i = Math.floor(story);
        // Null before the story (the opening) and after it (the portfolio): nothing to hold on to there.
        place = i < starts.length && window.scrollY >= starts[0]! && window.scrollY <= end
          ? { index: i, fraction: story - i, start: starts[i]!, length: (starts[i + 1] ?? end) - starts[i]!, width: window.innerWidth, height: window.innerHeight }
          : null;
      }
      storyStore.target = story;
      storyStore.live = window.scrollY < Math.max(0, starts[0] ?? 0) + 40;

      const index = Math.min(shown.length - 1, Math.floor(story + 0.02));
      if (enabled && chapter !== null && chapter !== index) play("whoosh");
      chapter = index;
      for (const link of document.querySelectorAll<HTMLAnchorElement>(".site-header nav a")) {
        if (link.hash === `#${shown[index]}`) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
      if (enabled && ids[Math.floor(story)] === "work") {
        window.dispatchEvent(new CustomEvent("story:project", { detail: projectAt(story % 1, projectCount) }));
      }
    };
    const schedule = () => { frame ||= requestAnimationFrame(measure); };

    // The pinned chapters need GSAP, loaded only when the 3D story runs.
    let pinned: PinnedChapters | null = null;
    let cancelled = false;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const restore = () => {
      const section = place && document.getElementById(ids[place.index]!);
      if (!place || !section) return;
      const header = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0;
      const layer = window.matchMedia("(max-width: 720px)").matches ? document.querySelector<HTMLElement>(".fx-layer")?.offsetHeight ?? 0 : 0;
      const start = section.getBoundingClientRect().top + window.scrollY - header - layer;
      const next = document.getElementById(ids[place.index + 1] ?? "");
      const length = next ? next.getBoundingClientRect().top - section.getBoundingClientRect().top : storyEnd() - start;
      const moved = Math.abs(start - place.start) > 2 || Math.abs(length - place.length) > 2;
      if (!moved && !jolted) return;
      window.scrollTo(0, start + place.fraction * length);
      restored = window.scrollY;
      // The next resize is compared with things as they are now.
      Object.assign(place, { start, length, width: window.innerWidth, height: window.innerHeight });
    };
    const repin = () => {
      clearTimeout(pending);
      pending = setTimeout(() => {
        pinned?.refresh();
        if (resizing) { restore(); resizing = false; jolted = false; }
        schedule();
      }, 150);
    };
    const onResize = () => {
      resizing = true;
      jolted ||= !!place && (window.innerWidth !== place.width || Math.abs(window.innerHeight - place.height) > 150);
      repin();
    };
    if (enabled) {
      void import("./pin-chapters").then(({ pinChapters }) => {
        if (cancelled) return;
        pinned = pinChapters(ids);
        // Chapter heights have just changed, so a linked chapter has to be found again.
        const hash = ids.find((id) => `#${id}` === window.location.hash);
        (anchor ?? (hash ? document.getElementById(hash) : null))?.scrollIntoView();
        schedule();
      });
    }

    const observer = new ResizeObserver(() => { schedule(); repin(); });
    observer.observe(document.body);
    // Content inside a pinned chapter (laptop tabs, the contact review step) can change size without moving the page.
    for (const id of ids) {
      const inner = document.querySelector(`#${id} .chapter-inner`);
      if (inner) observer.observe(inner);
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(pending);
      pinned?.destroy();
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
    };
  }, [enabled, ids, projectCount, setMode]);

  // While the story page is open, shortcuts land at once instead of smooth-scrolling through the day.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.story = "";
    return () => { delete root.dataset.story; delete root.dataset.fx; };
  }, []);

  // Without 3D there is still the glass card.
  if (enabled === null) return <GlassPreview items={items} />;

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    try { localStorage.setItem(STORAGE_KEY, enabled ? "off" : "on"); } catch { /* private mode: the choice lasts for this visit */ }
    wipe(e.currentTarget, () => {
      // Each world starts from its own beginning.
      window.scrollTo(0, 0);
      setEnabled(!enabled);
    });
  };

  return (
    <>
      <GlassPreview items={items} />
      {!enabled && items.length > 0 && <Showcase items={items} lowPower={lowPower} />}
      {enabled && (
        <div className="fx-layer" aria-hidden="true">
          <Boundary onError={() => setEnabled(null)}>
            <StoryCanvas closeUp={display.deskScreen} ids={ids} projectCount={projectCount} lowPower={lowPower} onContextLost={() => setEnabled(null)} />
          </Boundary>
        </div>
      )}
      {enabled && <Cinema ids={ids} screen={screen} display={display} />}
      <button type="button" className="fx-toggle mode-switch" role="switch" aria-checked={enabled} onClick={toggle}>
        <span aria-hidden="true" className="mode-knob" />Story Mode: {enabled ? "on" : "off"}
      </button>
    </>
  );
}
