"use client";

import dynamic from "next/dynamic";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import Link from "next/link";
import { Component, useCallback, useEffect, useRef, type ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { detectCapability, decideStart, hasWebGL } from "@/lib/universe/capability";
import { labelRegistry } from "@/lib/universe/label-registry";
import { isNodeId, type NodeId, type SceneConfig, type UniverseNode } from "@/lib/universe/nodes";
import { useUniverseStore } from "@/lib/universe/store";

// Three.js / R3F load ONLY here, on demand, after the capability check. Never during the 2D site.
const UniverseCanvas = dynamic(() => import("@/components/scene/UniverseCanvas"), { ssr: false });

class CanvasBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onError(); }
  override render() { return this.state.failed ? null : this.props.children; }
}

type Props = {
  name: string;
  headline: string;
  nodes: UniverseNode[];
  /** Server-rendered 2D markup per node (same content as the 2D site). */
  panels: Partial<Record<NodeId, ReactNode>>;
  config: SceneConfig;
  defaultTheme: "system" | "light" | "dark";
  /** Show the "Ask about Tushar" assistant (server decides from configuration). */
  chat?: boolean;
};

export function UniverseShell({ name, headline, nodes, panels, config, defaultTheme, chat = false }: Props) {
  const mode = useUniverseStore((s) => s.mode);
  const active = useUniverseStore((s) => s.active);
  const setMode = useUniverseStore((s) => s.setMode);
  const note = useUniverseStore((s) => s.note);
  const lowPower = useUniverseStore((s) => s.lowPower);
  const setNote = useUniverseStore((s) => s.setNote);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const lastFocusedButton = useRef<HTMLElement | null>(null);

  // 1. Register nodes, theme and motion preference, then decide whether 3D starts.
  useEffect(() => {
    const store = useUniverseStore.getState();
    store.setNodes(nodes);
    const root = document.documentElement;
    const syncTheme = () => {
      const attr = root.getAttribute("data-theme");
      store.setTheme(attr === "light" || attr === "dark" ? attr : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", syncTheme);

    const cap = detectCapability({ matchMedia: (q) => window.matchMedia(q), navigator: navigator as never, hasWebGL: () => hasWebGL() });
    store.setReducedMotion(cap.reducedMotion);
    store.setLowPower(cap.lowEnd || cap.smallScreen);
    const decision = nodes.length === 0 ? "unavailable" : decideStart(cap);
    if (decision === "start") store.setMode("3d");
    else {
      store.setMode(decision === "ask" ? "idle" : "2d");
      if (decision === "unavailable") store.setNote(nodes.length === 0 ? "Nothing is published yet." : "3D is not available on this device. The classic site has everything.");
    }
    return () => { observer.disconnect(); mq.removeEventListener("change", syncTheme); };
  }, [nodes]);

  // 2. Deep links (#work) and the back button.
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      useUniverseStore.getState().focusNode(isNodeId(id) ? id : null);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("popstate", fromHash);
    return () => { window.removeEventListener("hashchange", fromHash); window.removeEventListener("popstate", fromHash); };
  }, []);

  const select = useCallback((id: NodeId | null, trigger?: HTMLElement | null) => {
    if (trigger) lastFocusedButton.current = trigger;
    if (!useUniverseStore.getState().focusNode(id)) return;
    const hash = id ? `#${id}` : window.location.pathname + window.location.search;
    if (id ? window.location.hash !== hash : window.location.hash) window.history.pushState(null, "", hash);
  }, []);

  // Subscribe once: keep the URL in step when the store changes from elsewhere (canvas clicks, chatbot).
  useEffect(() => useUniverseStore.subscribe((s, prev) => {
    if (s.active === prev.active) return;
    const wanted = s.active ? `#${s.active}` : "";
    if (window.location.hash !== wanted) window.history.pushState(null, "", wanted || window.location.pathname + window.location.search);
  }), []);

  // 3. Escape returns to the overview.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && useUniverseStore.getState().active) select(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  // 4. Focus management: into the panel when it opens, back to the trigger when it closes.
  const prevActive = useRef<NodeId | null>(null);
  useEffect(() => {
    if (active && !prevActive.current) panelHeading.current?.focus();
    else if (active && prevActive.current !== active) panelHeading.current?.focus();
    if (!active && prevActive.current) lastFocusedButton.current?.focus();
    prevActive.current = active;
  }, [active]);

  const activeNode = nodes.find((n) => n.id === active);
  const is3d = mode === "3d";

  return (
    <div className={`universe${is3d ? " universe-3d" : ""}`} data-mode={mode}>
      {is3d && (
        <div className="universe-canvas" aria-hidden="true">
          <CanvasBoundary onError={() => { setMode("2d"); setNote("The 3D view could not load. The classic site has everything."); }}>
            <UniverseCanvas config={config} lowPower={lowPower} onContextLost={() => { setMode("2d"); setNote("The 3D view stopped (graphics context lost). The classic site has everything."); }} />
          </CanvasBoundary>
          {nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              tabIndex={-1}
              className="universe-label"
              style={{ opacity: 0, ["--node" as string]: n.color }}
              ref={(el) => { if (el) labelRegistry.set(n.id, el); else labelRegistry.delete(n.id); }}
              onClick={(e) => select(n.id, e.currentTarget)}
              onPointerEnter={() => useUniverseStore.getState().setHovered(n.id)}
              onPointerLeave={() => useUniverseStore.getState().setHovered(null)}
            >
              {n.label}
            </button>
          ))}
        </div>
      )}

      <div className="universe-ui">
        <header className="universe-top">
          <Link href="/" className="brand">← Classic site</Link>
          <div className="universe-top-actions">
            {chat && <ChatLauncher mode="universe" variant="inline" />}
            <ThemeToggle defaultTheme={defaultTheme} />
          </div>
        </header>

        {mode === "idle" && (
          <p className="universe-launch">
            <button type="button" className="button" onClick={() => setMode("3d")}>Launch the 3D universe</button>
            <span className="muted"> Your device asked for less motion or data, so 3D waits until you start it.</span>
          </p>
        )}

        {note && <p role="status" className="muted universe-note">{note}</p>}

        {!activeNode && (
          <div className="universe-hero">
            <h1>{name}</h1>
            <p className="universe-headline">{headline}</p>
            {is3d && <p className="muted">Select a node, or use the section buttons below. Press Escape to return.</p>}
          </div>
        )}

        {nodes.map((n) => (
          <section
            key={n.id}
            id={`panel-${n.id}`}
            className="universe-panel"
            hidden={active !== n.id}
            aria-labelledby={`panel-h-${n.id}`}
          >
            <div className="universe-panel-head">
              <h2 id={`panel-h-${n.id}`} ref={active === n.id ? panelHeading : undefined} tabIndex={-1}>{n.label}</h2>
              <button type="button" onClick={() => select(null)} aria-label={`Close ${n.label} and return to the overview`}>Close</button>
            </div>
            <div className="universe-panel-body">{panels[n.id]}</div>
          </section>
        ))}

        <nav aria-label="Universe sections" className="universe-nav">
          <ul>
            <li><button type="button" aria-pressed={active === null} onClick={(e) => select(null, e.currentTarget)}>Overview</button></li>
            {nodes.map((n) => (
              <li key={n.id}>
                <button type="button" aria-pressed={active === n.id} aria-controls={`panel-${n.id}`} onClick={(e) => select(n.id, e.currentTarget)}>{n.label}</button>
              </li>
            ))}
          </ul>
        </nav>
        <p role="status" aria-live="polite" className="sr-only">{activeNode ? `Showing ${activeNode.label}` : "Overview"}</p>
      </div>
    </div>
  );
}
