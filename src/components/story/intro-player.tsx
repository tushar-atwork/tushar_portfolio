"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { subtitleLines } from "@/lib/intro";
import { duck, getState, subscribe } from "@/lib/sound/engine";
import { storyStore } from "@/lib/story/store";

const NEVER_KEY = "intro-never";
const LATER_KEY = "intro-later";
const WAVE_MS = 2200;
const IDLE_MS = 2500;

type Phase = "closed" | "prompt" | "playing" | "done";

const noSubscribe = () => () => {};

/**
 * "Meet Tushar": a spoken introduction with subtitles. It only ever starts from a
 * click. Uses the recording if it loads, otherwise the browser's speech voice.
 */
export function IntroPlayer({ text, src }: { text: string; src: string }) {
  const lines = useMemo(() => subtitleLines(text), [text]);
  const [phase, setPhase] = useState<Phase>("closed");
  const [line, setLine] = useState(0);
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  /** Stops everything belonging to the current playback. */
  const stop = useRef<() => void>(() => {});

  const end = useCallback((next: Phase) => {
    stop.current();
    stop.current = () => {};
    duck(false);
    setPhase(next);
    if (next !== "done") { storyStore.intro = null; return; }
    storyStore.intro = "idle";
    const timer = setTimeout(() => { storyStore.intro = null; }, IDLE_MS);
    stop.current = () => clearTimeout(timer);
  }, []);

  const start = () => {
    stop.current();
    try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* the prompt may show again */ }
    setPhase("playing");
    setLine(0);
    duck(true);
    storyStore.intro = "wave";

    let cancelled = false;
    let speaking = false;
    const timers: ReturnType<typeof setTimeout>[] = [setTimeout(() => { storyStore.intro = "talk"; }, WAVE_MS)];
    const audio = new Audio(src);
    const utterances: SpeechSynthesisUtterance[] = []; // kept referenced, or some browsers drop their events
    const finished = () => { if (!cancelled) end("done"); };

    const speak = () => {
      if (cancelled || speaking) return;
      speaking = true;
      audio.pause();
      if (!("speechSynthesis" in window)) {
        // No voice available: show the subtitles at reading pace.
        let at = 0;
        lines.forEach((l, i) => { timers.push(setTimeout(() => setLine(i), at)); at += 900 + l.length * 55; });
        timers.push(setTimeout(finished, at));
        return;
      }
      window.speechSynthesis.cancel();
      lines.forEach((l, i) => {
        const u = new SpeechSynthesisUtterance(l);
        u.lang = "en-IN";
        u.volume = getState().volume;
        u.onstart = () => { if (!cancelled) setLine(i); };
        if (i === lines.length - 1) u.onend = finished;
        u.onerror = (e) => { if (e.error !== "canceled" && e.error !== "interrupted") finished(); };
        utterances.push(u);
        window.speechSynthesis.speak(u);
      });
    };

    // Subtitles for a recording are estimated from how far through it we are.
    const total = lines.reduce((n, l) => n + l.length, 0);
    audio.ontimeupdate = () => {
      if (cancelled || speaking || !Number.isFinite(audio.duration)) return;
      let left = (audio.currentTime / audio.duration) * total;
      let i = 0;
      while (i < lines.length - 1 && left > lines[i]!.length) left -= lines[i++]!.length;
      setLine(i);
    };
    audio.onended = finished;
    audio.onerror = speak;
    audio.volume = getState().volume;
    audio.play().catch(speak);

    const volume = subscribe(() => { audio.volume = getState().volume; });
    const visibility = () => {
      if (speaking) window.speechSynthesis?.[document.hidden ? "pause" : "resume"]();
      else if (document.hidden) audio.pause();
      else void audio.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", visibility);

    stop.current = () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      audio.pause();
      if (speaking) window.speechSynthesis?.cancel();
      document.removeEventListener("visibilitychange", visibility);
      volume();
    };
  };

  useEffect(() => {
    let prompt: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!localStorage.getItem(NEVER_KEY) && !sessionStorage.getItem(LATER_KEY)) prompt = setTimeout(() => setPhase("prompt"), 1500);
    } catch { /* storage blocked: the button is still there */ }
    return () => { clearTimeout(prompt); stop.current(); storyStore.intro = null; duck(false); };
  }, []);

  useEffect(() => {
    if (phase === "closed") return;
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") end("closed"); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [phase, end]);

  const later = () => {
    try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* ignore */ }
    end("closed");
  };
  const never = () => {
    try { localStorage.setItem(NEVER_KEY, "1"); } catch { /* ignore */ }
    end("closed");
  };

  if (!mounted) return null;
  const root = document.querySelector(".neon") ?? document.body;

  return (
    <>
      <button type="button" className="button button-secondary meet" onClick={start}>Meet Tushar</button>
      {phase !== "closed" && createPortal(
        <div className="intro-bar" role="region" aria-label="Introduction">
          {phase === "prompt" && <p>Hear a short spoken introduction?</p>}
          {phase === "playing" && <p className="subtitle">{lines[line]}</p>}
          {phase === "done" && <p>That is the introduction.</p>}
          <div className="intro-actions">
            {phase === "prompt" && (<><button type="button" className="button" onClick={start}>Play</button><button type="button" onClick={later}>Not now</button></>)}
            {phase === "playing" && <button type="button" onClick={() => end("closed")}>Skip</button>}
            {phase === "done" && (<><button type="button" className="button" onClick={start}>Replay</button><button type="button" onClick={() => end("closed")}>Close</button></>)}
            {phase !== "playing" && <button type="button" onClick={never}>Don&apos;t play again</button>}
          </div>
        </div>,
        root,
      )}
    </>
  );
}
