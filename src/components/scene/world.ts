"use client";

import { useEffect, useRef, type RefObject } from "react";
import { SECTION_SHAPES, type ShapeName } from "@/lib/universe/field-shapes";

/**
 * What the scene reacts to: the section on screen, the pointer and drag. Kept in
 * a mutable ref that the frame loop reads, so input never re-renders React.
 */
export type Station = {
  shape: ShapeName;
  /** Particle cloud: fraction of the screen width right of centre, size and strength. */
  side: number;
  size: number;
  strength: number;
  /** Reactor core: size (0 hides it), how violently it boils, and how far towards hot magenta it is. */
  core: number;
  energy: number;
  heat: number;
};

const HERO: Station = { shape: "sphere", side: 0.23, size: 1.15, strength: 0.75, core: 1, energy: 0.34, heat: 0 };

const STATIONS: Record<string, Omit<Station, "shape">> = {
  about: { side: 0.31, size: 0.8, strength: 0.85, core: 0, energy: 0.3, heat: 0.3 },
  work: { side: 0.34, size: 1, strength: 0.3, core: 0, energy: 0.3, heat: 0 },
  skills: { side: 0, size: 1.45, strength: 0.22, core: 0, energy: 0.3, heat: 0.5 },
  experience: { side: 0.32, size: 0.85, strength: 0.7, core: 0, energy: 0.3, heat: 0.7 },
  "ai-lab": { side: 0.3, size: 1, strength: 0.6, core: 0.45, energy: 0.6, heat: 0.4 },
  contact: { side: 0.31, size: 0.95, strength: 0.6, core: 0.75, energy: 0.55, heat: 1 },
};

export type World = {
  station: Station;
  /** Pointer in normalised device coordinates; x = 9 means "no pointer". */
  pointer: { x: number; y: number };
  burst: null | { x: number; y: number };
  drag: null | { x: number; y: number };
  spin: { x: number; y: number };
  /** Scroll speed, smoothed, roughly -1..1. Written by the camera every frame. */
  velocity: number;
};

function stationForScroll(): Station {
  const line = window.innerHeight * 0.55;
  let found = HERO;
  let lastId = "";
  for (const [id, shape] of SECTION_SHAPES) {
    const el = document.getElementById(id);
    if (!el) continue;
    lastId = id;
    if (el.getBoundingClientRect().top < line) found = { shape, ...STATIONS[id]! };
  }
  // The last section can be too short to ever cross the line.
  if (lastId === "contact" && window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    found = { shape: "wave", ...STATIONS.contact! };
  }
  return found;
}

export function useWorld(): RefObject<World> {
  const world = useRef<World>({ station: HERO, pointer: { x: 9, y: 9 }, burst: null, drag: null, spin: { x: 0, y: 0 }, velocity: 0 });

  useEffect(() => {
    const w = world.current;
    const onScroll = () => { w.station = stationForScroll(); };
    const toNdc = (e: PointerEvent) => ({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 });
    const onMove = (e: PointerEvent) => {
      w.pointer = toNdc(e);
      if (w.drag) {
        w.spin.y += (e.clientX - w.drag.x) * 0.008;
        w.spin.x += (e.clientY - w.drag.y) * 0.005;
        w.drag = { x: e.clientX, y: e.clientY };
      }
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest("a, button, input, textarea, select, label, .card, .chat-panel, .orbit")) return;
      w.burst = toNdc(e);
      // Touch is left alone so that swiping still scrolls the page.
      if (e.pointerType !== "touch" && e.button === 0) w.drag = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => { w.drag = null; };
    const onLeave = () => { w.pointer = { x: 9, y: 9 }; w.drag = null; };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return world;
}
