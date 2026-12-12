"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { decideStart, detectCapability, hasWebGL } from "@/lib/universe/capability";

// Three.js loads only through this import, after the page is idle and the device has been checked.
const SiteScene = dynamic(() => import("@/components/scene/SiteScene"), { ssr: false });

const STORAGE_KEY = "fx";

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onError(); }
  override render() { return this.state.failed ? null : this.props.children; }
}

function readPreference(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

/** Tilts `.card` elements towards the pointer (mouse and pen only). Returns the cleanup. */
function tiltCards(): () => void {
  let current: HTMLElement | null = null;
  const reset = () => {
    for (const p of ["--rx", "--ry", "--gx", "--gy"]) current?.style.removeProperty(p);
    current?.classList.remove("tilting");
    current = null;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const card = (e.target as Element).closest?.<HTMLElement>(".card") ?? null;
    if (card !== current) reset();
    if (!card) return;
    current = card;
    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    card.classList.add("tilting");
    card.style.setProperty("--rx", `${((0.5 - y) * 10).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${((x - 0.5) * 12).toFixed(2)}deg`);
    card.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    card.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
  };
  document.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", reset);
  return () => {
    reset();
    document.removeEventListener("pointermove", onMove);
    document.documentElement.removeEventListener("pointerleave", reset);
  };
}

/** A ring that trails the mouse and swells over anything clickable. The normal cursor stays. */
function trailCursor(): () => void {
  if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const ring = document.createElement("div");
  ring.className = "cursor-ring";
  ring.setAttribute("aria-hidden", "true");
  document.body.append(ring);
  let x = -100, y = -100, rx = -100, ry = -100, frame = 0;
  const onMove = (e: PointerEvent) => {
    x = e.clientX;
    y = e.clientY;
    ring.classList.toggle("over", !!(e.target as Element).closest?.("a, button, input, textarea, .card, .orbit"));
  };
  const tick = () => {
    rx += (x - rx) * 0.18;
    ry += (y - ry) * 0.18;
    ring.style.translate = `${rx}px ${ry}px`;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  document.addEventListener("pointermove", onMove, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("pointermove", onMove);
    ring.remove();
  };
}

/** The home page's 3D world, its on/off switch, the card tilt and the cursor ring. Purely decorative: the page works without it. */
export function SiteEffects({ monogram }: { monogram: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null); // null: not available or not checked yet
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    // Wait for an idle moment so the 3D code never competes with the first paint.
    const start = () => {
      const cap = detectCapability({ matchMedia: (q) => window.matchMedia(q), navigator: navigator as never, hasWebGL: () => hasWebGL() });
      if (!cap.webgl) return;
      setLowPower(cap.lowEnd || cap.smallScreen);
      const preference = readPreference();
      setEnabled(preference ? preference === "on" : decideStart(cap) === "start");
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.dataset.fx = "on";
    const untilt = tiltCards();
    const untrail = trailCursor();
    return () => { delete root.dataset.fx; untilt(); untrail(); };
  }, [enabled]);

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
            <SiteScene monogram={monogram} lowPower={lowPower} onContextLost={() => setEnabled(null)} />
          </Boundary>
        </div>
      )}
      <button type="button" className="fx-toggle" aria-pressed={enabled} onClick={toggle}>
        3D effects: {enabled ? "on" : "off"}
      </button>
    </>
  );
}
