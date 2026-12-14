"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { openGlass } from "./open-glass";
import type { ShowcaseItem, StationId } from "./types";

const PortfolioCanvas = dynamic(() => import("@/components/scene/portfolio/PortfolioCanvas"), { ssr: false });

const STATIONS: Record<StationId, string> = { projects: "Projects", experience: "Experience", "ai-lab": "AI Lab", skills: "Skills", about: "About" };

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

/** Lets the page step aside while the visitor is travelling the world. */
const mark = (hero: HTMLElement, browsing: boolean) => { hero.toggleAttribute("data-open", browsing); };
const stationInHash = (items: ShowcaseItem[]) => items.findIndex((i) => `#view-${i.station}` === window.location.hash);

/** Story Mode off: the 3D world and the controls for moving through it. Loaded in the browser only. */
export default function Showcase({ items, lowPower }: { items: ShowcaseItem[]; lowPower: boolean }) {
  const [hero] = useState(() => document.querySelector<HTMLElement>(".pf-hero"));
  const [index, setIndex] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  const [lost, setLost] = useState(false);
  const pushed = useRef(false);
  const item = items[index]!;
  const stations = [...new Set(items.map((i) => i.station))];

  /** Travel to an item. The first step gets a history entry, so Back returns to the overview. */
  const go = useCallback((to: number) => {
    const next = Math.max(0, Math.min(items.length - 1, to));
    const hash = `#view-${items[next]!.station}`;
    if (!browsing) {
      window.history.pushState(null, "", hash);
      pushed.current = true;
      hero?.scrollIntoView();
    } else window.history.replaceState(null, "", hash);
    setIndex(next);
    setBrowsing(true);
  }, [items, browsing, hero]);

  const home = useCallback(() => {
    if (pushed.current) window.history.back();
    else {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setBrowsing(false);
      setIndex(0);
    }
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest("[data-pf-explore]") || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      go(0);
    };
    const onPop = () => {
      const at = stationInHash(items);
      pushed.current = false;
      setBrowsing(at >= 0);
      setIndex((current) => (at < 0 ? 0 : items[current]?.station === items[at]!.station ? current : at));
    };
    hero?.addEventListener("click", onClick);
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      hero?.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, [hero, items, go]);

  useEffect(() => {
    if (!hero || !browsing) return;
    mark(hero, true);
    return () => mark(hero, false);
  }, [hero, browsing]);

  // Arrow keys and Escape while travelling; swipes on a touch screen.
  useEffect(() => {
    if (!hero) return;
    const busy = (target: EventTarget | null) => !!document.querySelector("dialog[open]") || !!(target as Element | null)?.closest?.("input, textarea, select");
    const onKey = (e: KeyboardEvent) => {
      if (!browsing || busy(e.target)) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === "Escape") home();
    };
    let from: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => { from = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : null; };
    const onUp = (e: PointerEvent) => {
      if (!from) return;
      const dx = e.clientX - from.x;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - from.y)) go(index + (dx < 0 ? 1 : -1));
      from = null;
    };
    window.addEventListener("keydown", onKey);
    hero.addEventListener("pointerdown", onDown);
    hero.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      hero.removeEventListener("pointerdown", onDown);
      hero.removeEventListener("pointerup", onUp);
    };
  }, [hero, browsing, index, go, home]);

  const stage = hero?.querySelector("#pf-stage");
  if (!hero || !stage) return null;

  return (
    <>
      {!lost && createPortal(
        <Boundary>
          <PortfolioCanvas items={items} index={index} browsing={browsing} events={hero} lowPower={lowPower}
            onPick={(i) => (i === index ? openGlass(items[i]!.key) : go(i))} onContextLost={() => setLost(true)} />
        </Boundary>,
        stage,
      )}
      {createPortal(
        <>
          <nav className="pf-dock" aria-label="Portfolio sections">
            <ul>
              <li><button type="button" aria-current={browsing ? undefined : "true"} onClick={home}>Home</button></li>
              {stations.map((s) => (
                <li key={s}><button type="button" aria-current={browsing && item.station === s ? "true" : undefined} onClick={() => go(items.findIndex((i) => i.station === s))}>{STATIONS[s]}</button></li>
              ))}
              <li><a href="#contact">Contact</a></li>
            </ul>
          </nav>
          {browsing && (
            <div className="pf-browse">
              <button type="button" className="pf-step" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous">←</button>
              <div aria-live="polite">
                <span>{item.kicker} · {index + 1} of {items.length}</span>
                <strong>{item.title}</strong>
                <button type="button" data-glass={item.key}>View details</button>
              </div>
              <button type="button" className="pf-step" onClick={() => go(index + 1)} disabled={index === items.length - 1} aria-label="Next">→</button>
            </div>
          )}
        </>,
        hero,
      )}
    </>
  );
}
