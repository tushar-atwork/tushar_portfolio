"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { currentActivity, minutesOfDay, parseTime, type RoutineConfig } from "@/lib/routine";
import { storyStore } from "@/lib/story/store";

const STORAGE_KEY = "localTime";

// The visitor's "use my local time" choice, kept even where storage is blocked.
let chosen: boolean | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function readChoice(): boolean {
  if (chosen === null) {
    try { chosen = localStorage.getItem(STORAGE_KEY) === "1"; } catch { chosen = false; }
  }
  return chosen;
}
function choose(value: boolean) {
  chosen = value;
  try { localStorage.setItem(STORAGE_KEY, value ? "1" : "0"); } catch { /* this visit only */ }
  listeners.forEach((listener) => listener());
}

/**
 * "Right now: at the gym (back at 8 PM)". Reads the clock every minute, in the
 * owner's time zone unless the visitor picks their own, and tells the scene.
 */
export function RightNow({ config }: { config: RoutineConfig }) {
  const mine = useSyncExternalStore(subscribe, readChoice, () => false);
  const [now, setNow] = useState<{ minutes: number; preview: string | null } | null>(null);
  const { timezone } = config;

  useEffect(() => {
    // "?previewTime=19:30" is the admin panel's way to check any hour.
    const preview = new URLSearchParams(window.location.search).get("previewTime");
    const fixed = parseTime(preview);
    const tick = () => setNow({ minutes: fixed ?? minutesOfDay(new Date(), mine ? undefined : timezone), preview: fixed === null ? null : preview });
    tick();
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [mine, timezone]);

  const current = now && currentActivity(now.minutes, config);

  useEffect(() => {
    storyStore.activity = current?.activity ?? null;
    storyStore.minutes = now?.minutes ?? 0;
  }, [current?.activity, now?.minutes]);
  useEffect(() => () => { storyStore.activity = null; }, []);

  if (!now || !current) return null;

  return (
    <div className="right-now">
      <p key={current.activity} role="status">
        {now.preview ? `Preview of ${now.preview}` : "Right now"}: {current.caption}
      </p>
      {!now.preview && (
        <label>
          <input type="checkbox" checked={mine} onChange={(e) => choose(e.target.checked)} /> Use my local time
        </label>
      )}
    </div>
  );
}
