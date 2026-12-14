/** Every sound the site can play. Pure data, shared by the site, the admin UI and validation. */
export const EFFECT_IDS = ["ambient", "hover", "click", "whoosh", "chat-open", "chat-send", "chat-receive", "typing", "clank", "breath"] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

export const AUDIO_SLOTS = ["intro", ...EFFECT_IDS] as const;
export type AudioSlot = (typeof AUDIO_SLOTS)[number];

export const SOUND_LABELS: Record<AudioSlot, string> = {
  intro: "Voice introduction", ambient: "Ambient loop", hover: "Hover tick", click: "Click", whoosh: "Chapter whoosh",
  "chat-open": "Chat opened", "chat-send": "Chat sent", "chat-receive": "Chat received",
  typing: "Keyboard typing loop", clank: "Gym weights", breath: "Gym breathing",
};

export const LOOPED: ReadonlySet<EffectId> = new Set(["ambient", "typing", "clank", "breath"]);

/** Each sound's level under the master volume. */
export const EFFECT_LEVELS: Record<EffectId, number> = {
  ambient: 0.25, hover: 0.2, click: 0.45, whoosh: 0.35, "chat-open": 0.5, "chat-send": 0.45, "chat-receive": 0.5,
  typing: 0.2, clank: 0.2, breath: 0.2,
};

export const AUDIO_FORMATS = ["mp3", "ogg", "wav"] as const;
export const maxAudioBytes = (slot: AudioSlot) => (slot === "intro" ? 3 * 1024 * 1024 : 100 * 1024);

/** Effects ship with the site; the introduction is Tushar's own recording. */
export const localSoundUrl = (slot: AudioSlot) => `/audio/${slot}.mp3`;

export type StoredAudio = { publicId: string; format: (typeof AUDIO_FORMATS)[number] };

export function cloudAudioUrl(cloudName: string, audio: StoredAudio): string {
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/video/upload/${audio.publicId}.${audio.format}`;
}

/** What the public pages need: a URL per sound, or nothing for sounds switched off. */
export function resolveSounds(
  cloudName: string | null,
  uploaded: Partial<Record<AudioSlot, StoredAudio>> | undefined,
  disabled: readonly string[] | undefined,
): Partial<Record<AudioSlot, string>> {
  return Object.fromEntries(
    AUDIO_SLOTS.filter((slot) => !disabled?.includes(slot)).map((slot) => {
      const own = uploaded?.[slot];
      return [slot, own && cloudName ? cloudAudioUrl(cloudName, own) : localSoundUrl(slot)];
    }),
  );
}
