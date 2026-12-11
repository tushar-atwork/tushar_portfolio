"use client";

import { useSyncExternalStore } from "react";

type Mode = "system" | "light" | "dark";
const ORDER: Mode[] = ["system", "light", "dark"];
const LABEL: Record<Mode, string> = { system: "Auto", light: "Light", dark: "Dark" };
const EVENT = "theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}
/** The stored choice, or "" when none (or storage is unavailable). */
function readStored(): string {
  try {
    const v = localStorage.getItem("theme");
    return v === "light" || v === "dark" || v === "system" ? v : "";
  } catch {
    return "";
  }
}

function apply(mode: Mode) {
  if (mode === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", mode);
}

/** Cycles Auto, Light, Dark. The choice is remembered in this browser only. */
export function ThemeToggle({ defaultTheme }: { defaultTheme: Mode }) {
  const stored = useSyncExternalStore(subscribe, readStored, () => "");
  const mode = (stored || defaultTheme) as Mode;

  function next() {
    const nextMode = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]!;
    apply(nextMode);
    try { localStorage.setItem("theme", nextMode); } catch { /* storage unavailable: applies for this page only */ }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <button type="button" className="theme-toggle" onClick={next} aria-label={`Colour theme: ${LABEL[mode]}. Activate to change.`}>
      <span aria-hidden="true">Theme: {LABEL[mode]}</span>
    </button>
  );
}
