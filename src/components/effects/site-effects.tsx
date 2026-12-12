"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { decideStart, detectCapability, hasWebGL } from "@/lib/universe/capability";

// Three.js loads only through this import, after the page is idle and the device has been checked.
const ParticleField = dynamic(() => import("@/components/scene/ParticleField"), { ssr: false });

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

/** The home page's 3D layer, its on/off switch and the card tilt. Purely decorative: the page works without it. */
export function SiteEffects({ monogram }: { monogram: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null); // null: not available or not checked yet
  const [lowPower, setLowPower] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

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
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const attr = root.getAttribute("data-theme");
      setTheme(attr === "light" || attr === "dark" ? attr : mq.matches ? "dark" : "light");
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", sync);
    return () => { observer.disconnect(); mq.removeEventListener("change", sync); };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.dataset.fx = "on";
    const untilt = tiltCards();
    return () => { delete root.dataset.fx; untilt(); };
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
            <ParticleField monogram={monogram} theme={theme} lowPower={lowPower} onContextLost={() => setEnabled(null)} />
          </Boundary>
        </div>
      )}
      <button type="button" className="fx-toggle" aria-pressed={enabled} onClick={toggle}>
        3D effects: {enabled ? "on" : "off"}
      </button>
    </>
  );
}
