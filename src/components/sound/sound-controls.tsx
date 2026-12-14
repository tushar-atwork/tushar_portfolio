"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getServerState, getState, initSound, setOn, setVolume, subscribe } from "@/lib/sound/engine";
import type { AudioSlot } from "@/lib/sound/catalog";

/** Speaker toggle and master volume. Sound is off until the visitor turns it on. */
export function SoundControls({ sounds }: { sounds: Partial<Record<AudioSlot, string>> }) {
  const { on, volume } = useSyncExternalStore(subscribe, getState, getServerState);
  useEffect(() => initSound(sounds), [sounds]);

  return (
    <div className="sound-controls">
      {on && (
        <input type="range" min={0} max={1} step={0.05} value={volume} aria-label="Volume" onChange={(e) => setVolume(Number(e.target.value))} />
      )}
      <button type="button" aria-pressed={on} onClick={() => setOn(!on)}>
        <span aria-hidden="true">{on ? "🔊" : "🔇"}</span> Sound: {on ? "on" : "off"}
      </button>
    </div>
  );
}
