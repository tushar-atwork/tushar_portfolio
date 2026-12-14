/**
 * One small sound engine for the whole site. Sound belongs to Story Mode: nothing
 * plays outside it, and Howler is not even downloaded until the visitor turns sound
 * on. Browser-only.
 */
import type { Howl } from "howler";
import { EFFECT_LEVELS, LOOPED, type AudioSlot, type EffectId } from "./catalog.ts";

export type SoundState = { on: boolean; volume: number };

const STORAGE_KEY = "sound";
const SILENT_SERVER: SoundState = { on: false, volume: 0.6 };
/** Skipped for visitors who asked for less motion: the sounds that exist to accompany movement. */
const MOTION_SOUNDS: ReadonlySet<EffectId> = new Set(["whoosh", "hover"]);

let state: SoundState = SILENT_SERVER;
let urls: Partial<Record<AudioSlot, string>> = {};
let library: typeof import("howler") | null = null;
let ducked = false;
const howls = new Map<EffectId, Howl>();
const loops = new Set<EffectId>(["ambient"]);
const listeners = new Set<() => void>();

export const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getState = () => state;
export const getServerState = () => SILENT_SERVER;
export const soundUrls = () => urls;

/** Story Mode marks the document; see components/story/story-stage.tsx. */
const inStory = () => document.documentElement.dataset.fx === "on";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function load() {
  if (library) return library;
  const loaded = await import("howler");
  library = (loaded as unknown as { default?: typeof loaded }).default ?? loaded;
  return library;
}

function howl(id: EffectId): Howl | null {
  const src = urls[id];
  if (!library || !src) return null;
  let sound = howls.get(id);
  if (!sound) {
    // Uploaded files live on Cloudinary, which the CSP allows as media but not for XHR, so they stream through <audio>.
    sound = new library.Howl({ src: [src], loop: LOOPED.has(id), volume: EFFECT_LEVELS[id], html5: src.startsWith("https:") });
    howls.set(id, sound);
  }
  return sound;
}

function apply() {
  if (!library) return;
  library.Howler.volume(state.volume);
  const audible = state.on && inStory();
  library.Howler.mute(!audible || document.hidden);
  for (const id of LOOPED) {
    const wanted = audible && loops.has(id);
    const sound = wanted ? howl(id) : howls.get(id);
    if (!sound) continue;
    if (wanted && !sound.playing()) sound.play();
    else if (!wanted && sound.playing()) sound.pause();
  }
  howls.get("ambient")?.volume(EFFECT_LEVELS.ambient * (ducked ? 0.2 : 1));
}

function commit(next: SoundState) {
  state = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* the choice lasts for this visit */ }
  listeners.forEach((listener) => listener());
  if (state.on) void load().then(apply);
  else apply();
}

export const setOn = (on: boolean) => commit({ ...state, on });
export const setVolume = (volume: number) => commit({ ...state, volume: Math.min(1, Math.max(0, volume)) });

/** Sets the sound files and restores the saved choice. Returns a cleanup function. */
export function initSound(sounds: Partial<Record<AudioSlot, string>>): () => void {
  urls = sounds;
  let saved: Partial<SoundState> = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<SoundState>; } catch { /* start silent */ }
  state = { on: saved.on === true, volume: typeof saved.volume === "number" ? saved.volume : 0.6 };
  listeners.forEach((listener) => listener());

  // A saved "on" still has to wait for a gesture before the browser will play anything.
  const unlock = () => { if (state.on && inStory()) void load().then(apply); };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  const visibility = () => apply();
  document.addEventListener("visibilitychange", visibility);
  // Entering or leaving Story Mode starts or silences everything.
  const mode = new MutationObserver(() => { if (state.on && inStory()) void load().then(apply); else apply(); });
  mode.observe(document.documentElement, { attributes: true, attributeFilter: ["data-fx"] });

  let lastHover: Element | null = null;
  const control = (e: Event) => (e.target as Element | null)?.closest?.("a[href], button") ?? null;
  const hover = (e: Event) => {
    const element = control(e);
    if (element && element !== lastHover) play("hover");
    lastHover = element;
  };
  const click = (e: Event) => { if (control(e)) play("click"); };
  document.addEventListener("pointerover", hover);
  document.addEventListener("click", click);

  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    document.removeEventListener("visibilitychange", visibility);
    document.removeEventListener("pointerover", hover);
    document.removeEventListener("click", click);
    mode.disconnect();
  };
}

export function play(id: EffectId): void {
  if (!state.on || !library || document.hidden || !inStory() || (MOTION_SOUNDS.has(id) && reducedMotion())) return;
  howl(id)?.play();
}

export function setLoop(id: EffectId, active: boolean): void {
  if (loops.has(id) === active) return;
  if (active) loops.add(id);
  else loops.delete(id);
  apply();
}

/** Turns the ambient loop down while the voice introduction is speaking. */
export function duck(value: boolean): void {
  ducked = value;
  apply();
}
