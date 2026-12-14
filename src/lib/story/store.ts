import type { Activity } from "../routine.ts";

/**
 * The one piece of state shared by the page and the 3D canvas. A plain object,
 * read every frame, so scrolling never re-renders React.
 */
export const storyStore = {
  /** Where the scroll position says the story is. */
  target: 0,
  /** Where the scene has got to (it follows the target smoothly). */
  current: 0,
  /** Where the desk screen appears in the window, in CSS pixels. Null until the scene has drawn it. */
  screen: null as { x: number; y: number; w: number; h: number } | null,
  /** Which project is open on the laptop. */
  project: 0,
  /** At the very top of the page the scene shows what is happening right now instead of the story. */
  live: true,
  /** Set by the "right now" caption once it has read the clock. */
  activity: null as Activity | null,
  minutes: 0,
  /** Set while the voice introduction plays. */
  intro: null as "wave" | "talk" | "idle" | null,
};
