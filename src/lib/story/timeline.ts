/**
 * The whole day as one list of keyframes. `sample` is a pure function of the
 * story value, so scrolling backwards replays exactly what scrolling forwards showed.
 */
import { CHAPTERS, type ChapterId } from "./config.ts";
import { STATIONS, type Point, type StationId } from "./world.ts";

export const POSES = ["stand", "walk", "sit", "type", "sleep", "reach", "brush", "sip", "write", "eat", "gesture", "point", "stretch", "wave", "talk", "lift", "ride", "phone", "dress", "curtain", "perch"] as const;
export type Pose = (typeof POSES)[number];

export type SetId = "home" | "office" | "metro" | "bus" | "gym";
export type Outfit = "casual" | "formal" | "gym";

type Vec3 = readonly [number, number, number];
type Camera = { position: Vec3; target: Vec3; fov: number };

export const cam = (position: Vec3, target: Vec3, fov = 38): Camera => ({ position, target, fov });

export const CAMERAS = {
  bed: cam([-2.6, 2.7, -0.4], [-4.45, 0.6, -2.8], 46),
  window: cam([-1.6, 2.0, 0.5], [-3.3, 1.1, -3.1]),
  mirror: cam([0.9, 1.9, 0.2], [-0.8, 1.15, -3.2]),
  coffee: cam([3.7, 2.0, 0.3], [2.0, 1.05, -3.1]),
  desk: cam([2.3, 2.1, 3.0], [-0.1, 0.95, 0.4]),
  // Just ahead of the typist's face, onto the laptop.
  screen: cam([0.1, 1.36, 0.68], [0, 0.93, 0.32], 42),
  board: cam([-2.0, 2.0, 3.5], [-4.0, 1.2, 0]),
  table: cam([2.3, 2.3, 0.7], [4.4, 0.9, -2.5]),
  holo: cam([2.6, 2.3, 3.1], [-0.2, 1.3, 0.3], 42),
  prep: cam([-2.4, 2.0, 2.9], [0.1, 1.0, 0.4]),
  gallery: cam([0.4, 2.3, 4.8], [0.6, 1.15, 0], 46),
  night: cam([-2.3, 3.3, 0.9], [-4.4, 0.5, -2.7], 40),
  metro: cam([1.5, 1.7, 3.6], [0, 1.05, 0], 40),
  bus: cam([1.7, 1.6, 2.7], [-0.3, 0.95, -0.4], 40),
  gym: cam([2.3, 1.9, 3.5], [-0.15, 0.95, 0], 40),
} satisfies Record<string, Camera>;

export type Light = { sky: string; sun: string; sunIntensity: number; ambient: number };

export const LIGHTS = {
  dawn: { sky: "#1b2350", sun: "#7d8fe0", sunIntensity: 0.5, ambient: 0.55 },
  sunrise: { sky: "#f2b48a", sun: "#ffb27a", sunIntensity: 1.8, ambient: 0.9 },
  morning: { sky: "#bcd9f2", sun: "#fff1d6", sunIntensity: 2.2, ambient: 1.1 },
  noon: { sky: "#9fd0ff", sun: "#ffffff", sunIntensity: 2.4, ambient: 1.15 },
  afternoon: { sky: "#86aede", sun: "#ffe7c2", sunIntensity: 1.9, ambient: 0.95 },
  evening: { sky: "#e08a55", sun: "#ff8a4a", sunIntensity: 1.3, ambient: 0.75 },
  dusk: { sky: "#4a3470", sun: "#c07ad0", sunIntensity: 0.8, ambient: 0.65 },
  night: { sky: "#10143a", sun: "#8aa4ff", sunIntensity: 0.4, ambient: 0.45 },
} satisfies Record<string, Light>;

/** Scene switches, each 0 to 1, blended between keyframes. */
export type Props = { curtains: number; phone: number; lid: number; lamp: number; holo: number; gallery: number; duvet: number; board: number };
const NO_PROPS: Props = { curtains: 1, phone: 0, lid: 0, lamp: 0, holo: 0, gallery: 0, duvet: 0, board: 1 };

type Key = { at: number; station: StationId; pose: Pose; camera: keyof typeof CAMERAS; light: keyof typeof LIGHTS; props?: Partial<Props>; set?: SetId; outfit?: Outfit; time?: string };

/**
 * `at` is the fraction of the chapter. The stretch after a chapter's last key
 * leads into the next chapter's first key, so arriving on a chapter (by shortcut
 * or by scrolling) always shows that chapter's opening pose.
 */
export const CHAPTER_KEYS: Record<ChapterId, Key[]> = {
  wake: [
    { at: 0, station: "bed", pose: "sleep", camera: "bed", light: "dawn", props: { curtains: 0, phone: 1, duvet: 1 } },
    { at: 0.18, station: "bed", pose: "sleep", camera: "bed", light: "dawn", props: { curtains: 0, duvet: 1 } },
    { at: 0.3, station: "bedEdge", pose: "perch", camera: "bed", light: "dawn", props: { curtains: 0 } },
    { at: 0.44, station: "bedside", pose: "stretch", camera: "bed", light: "dawn", props: { curtains: 0 } },
    { at: 0.62, station: "window", pose: "curtain", camera: "window", light: "dawn", props: { curtains: 0 } },
    { at: 0.78, station: "window", pose: "curtain", camera: "window", light: "sunrise", props: { curtains: 1 } },
  ],
  about: [
    { at: 0, station: "mirror", pose: "brush", camera: "mirror", light: "sunrise" },
    { at: 0.26, station: "mirror", pose: "brush", camera: "mirror", light: "morning" },
    { at: 0.36, station: "mirror", pose: "dress", camera: "mirror", light: "morning" },
    { at: 0.48, station: "mirror", pose: "dress", camera: "mirror", light: "morning", outfit: "formal" },
    { at: 0.72, station: "coffee", pose: "reach", camera: "coffee", light: "morning", outfit: "formal" },
    { at: 0.84, station: "coffee", pose: "sip", camera: "coffee", light: "morning", outfit: "formal" },
  ],
  commute: [
    { at: 0, station: "transit", pose: "ride", camera: "metro", light: "morning", set: "metro", outfit: "formal" },
    { at: 0.8, station: "transit", pose: "ride", camera: "metro", light: "morning", set: "metro", outfit: "formal" },
  ],
  skills: [
    { at: 0, station: "desk", pose: "sit", camera: "desk", light: "morning" },
    { at: 0.14, station: "desk", pose: "type", camera: "desk", light: "morning", props: { lid: 1 } },
    { at: 0.3, station: "desk", pose: "type", camera: "screen", light: "morning", props: { lid: 1 } },
    { at: 0.9, station: "desk", pose: "type", camera: "screen", light: "morning", props: { lid: 1 } },
  ],
  experience: [
    { at: 0, station: "desk", pose: "type", camera: "desk", light: "noon", props: { lid: 1 } },
    { at: 0.14, station: "desk", pose: "type", camera: "desk", light: "noon", props: { lid: 1 } },
    { at: 0.46, station: "board", pose: "write", camera: "board", light: "noon", props: { lid: 1, board: 0 } },
    { at: 0.6, station: "board", pose: "write", camera: "board", light: "noon", props: { lid: 1 } },
  ],
  break: [
    { at: 0, station: "table", pose: "eat", camera: "table", light: "noon" },
    { at: 0.4, station: "table", pose: "eat", camera: "table", light: "noon" },
    { at: 0.62, station: "table", pose: "sit", camera: "table", light: "afternoon" },
  ],
  "ai-lab": [
    { at: 0, station: "desk", pose: "type", camera: "holo", light: "afternoon", props: { lid: 1 } },
    { at: 0.3, station: "desk", pose: "gesture", camera: "holo", light: "afternoon", props: { lid: 1, holo: 1 } },
    { at: 0.8, station: "desk", pose: "gesture", camera: "holo", light: "afternoon", props: { lid: 1, holo: 1 } },
  ],
  gym: [
    { at: 0, station: "seat", pose: "phone", camera: "bus", light: "evening", set: "bus", outfit: "formal" },
    { at: 0.42, station: "seat", pose: "phone", camera: "bus", light: "evening", set: "bus", outfit: "formal" },
    { at: 0.5, station: "gymFloor", pose: "lift", camera: "gym", light: "dusk", set: "gym", outfit: "gym", time: "19:00" },
    { at: 0.85, station: "gymFloor", pose: "lift", camera: "gym", light: "dusk", set: "gym", outfit: "gym", time: "19:00" },
  ],
  prep: [
    { at: 0, station: "desk", pose: "type", camera: "prep", light: "evening", props: { lid: 1, lamp: 1 } },
    { at: 0.45, station: "desk", pose: "sit", camera: "prep", light: "evening", props: { lid: 1, lamp: 1 } },
    { at: 0.8, station: "desk", pose: "type", camera: "prep", light: "evening", props: { lid: 1, lamp: 1 } },
  ],
  work: [
    { at: 0, station: "desk", pose: "type", camera: "gallery", light: "dusk", props: { lid: 1, lamp: 1, gallery: 1 } },
    { at: 0.45, station: "desk", pose: "point", camera: "gallery", light: "dusk", props: { lid: 1, lamp: 1, gallery: 1 } },
    { at: 0.8, station: "desk", pose: "type", camera: "gallery", light: "dusk", props: { lid: 1, lamp: 1, gallery: 1 } },
  ],
  contact: [
    { at: 0, station: "desk", pose: "sit", camera: "desk", light: "night", props: { lid: 1, lamp: 1 } },
    { at: 0.2, station: "desk", pose: "sit", camera: "desk", light: "night", props: { lid: 0, lamp: 0 } },
    { at: 0.56, station: "bedside", pose: "stand", camera: "night", light: "night", props: { curtains: 0 } },
    { at: 0.68, station: "bedEdge", pose: "perch", camera: "night", light: "night", props: { curtains: 0 } },
    { at: 0.82, station: "bed", pose: "sleep", camera: "night", light: "night", props: { curtains: 0, duvet: 1 } },
    { at: 1, station: "bed", pose: "sleep", camera: "night", light: "night", props: { curtains: 0, duvet: 1 } },
  ],
};

/** Where the whole chapter happens and what is worn, unless a key says otherwise. */
const PLACE: Partial<Record<ChapterId, { set: SetId; outfit: Outfit }>> = {
  skills: { set: "office", outfit: "formal" },
  experience: { set: "office", outfit: "formal" },
  break: { set: "office", outfit: "formal" },
  "ai-lab": { set: "office", outfit: "formal" },
};

export type Frame = {
  chapter: ChapterId;
  set: SetId;
  outfit: Outfit;
  x: number; y: number; z: number; yaw: number;
  /** Distance walked in the current walk, in metres: drives the step cycle so feet do not slide. */
  walked: number;
  weights: Partial<Record<Pose, number>>;
  /** The chapter's time of day, in minutes since midnight: what the wall clock shows. */
  clock: number;
  camera: Camera;
  light: { from: Light; to: Light; mix: number };
  props: Props;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Route between two stations along the hall lane. */
export function route(from: StationId, to: StationId): Point[] {
  const a = STATIONS[from], b = STATIONS[to];
  const points: Point[] = [a.at, ...[...a.approach].reverse(), ...b.approach, b.at];
  // Drop repeats so every leg has a direction.
  return points.filter((p, i) => i === 0 || Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) > 0.01);
}

function along(points: Point[], fraction: number) {
  const legs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  const total = legs.reduce((n, l) => n + l, 0);
  let left = clamp01(fraction) * total;
  for (let i = 0; i < legs.length; i++) {
    const len = legs[i]!;
    if (left <= len || i === legs.length - 1) {
      const a = points[i]!, b = points[i + 1]!;
      const t = len ? clamp01(left / len) : 0;
      return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), walked: clamp01(fraction) * total, total };
    }
    left -= len;
  }
  return { x: points[0]![0], z: points[0]![1], yaw: 0, walked: 0, total };
}

/** `ids` are the chapters actually on the page, in order. */
export function sample(ids: readonly ChapterId[], story: number, closeUp = true): Frame {
  const keys = ids.flatMap((id, i) => CHAPTER_KEYS[id].map((key) => ({
    ...key, t: i + key.at, chapter: id,
    set: key.set ?? PLACE[id]?.set ?? "home", outfit: key.outfit ?? PLACE[id]?.outfit ?? "casual",
  })));
  const max = ids.length;
  const s = Math.min(max, Math.max(0, story));
  let index = 0;
  while (index < keys.length - 1 && keys[index + 1]!.t <= s) index++;
  let a = keys[index]!, b = keys[index + 1] ?? a;
  let u = b.t > a.t ? clamp01((s - a.t) / (b.t - a.t)) : 0;
  // Sets are not connected: cut half way, with no walking or camera sweep between them.
  if (a.set !== b.set) { a = b = u < 0.5 ? a : b; u = 0; }
  const e = ease(u);

  const from = STATIONS[a.station], to = STATIONS[b.station];
  let x = from.at[0], z = from.at[1], y = from.y, yaw = from.yaw, walked = 0;
  let weights: Partial<Record<Pose, number>> = a.pose === b.pose || e === 0 ? { [a.pose]: 1 } : e === 1 ? { [b.pose]: 1 } : { [a.pose]: 1 - e, [b.pose]: e };

  if (a.station !== b.station) {
    // Sitting up, standing and lying back down happen in place, not as a walk.
    const inBed = ["bed", "bedEdge", "bedside"];
    const slide = inBed.includes(a.station) && inBed.includes(b.station);
    if (slide) {
      x = lerp(from.at[0], to.at[0], e); z = lerp(from.at[1], to.at[1], e); y = lerp(from.y, to.y, e); yaw = turn(from.yaw, to.yaw, e);
    } else {
      // Ease into the walk, cross the middle, ease out into the next pose.
      const path = route(a.station, b.station);
      const move = ease((u - 0.08) / 0.84);
      const p = along(path, move);
      const leaving = ease(u / 0.15), arriving = ease((u - 0.85) / 0.15);
      x = p.x; z = p.z; walked = p.walked;
      y = lerp(from.y, to.y, arriving);
      yaw = turn(turn(from.yaw, p.yaw, leaving), to.yaw, arriving);
      weights = {};
      const add = (pose: Pose, w: number) => { if (w > 0) weights[pose] = (weights[pose] ?? 0) + w; };
      add(a.pose, 1 - leaving);
      add("walk", leaving * (1 - arriving));
      add(b.pose, leaving * arriving);
    }
  }

  const propsA = { ...NO_PROPS, ...a.props }, propsB = { ...NO_PROPS, ...b.props };
  const props = { ...NO_PROPS };
  for (const k of Object.keys(props) as (keyof Props)[]) props[k] = lerp(propsA[k], propsB[k], e);

  // Without the desk screen there is nothing to lean in for.
  const view = (name: keyof typeof CAMERAS) => CAMERAS[!closeUp && name === "screen" ? "desk" : name];
  const camA = view(a.camera), camB = view(b.camera);
  const chapter = ids[Math.min(max - 1, Math.floor(s))]!;
  // A key may give its own time (the gym is later than the bus ride in the same chapter).
  const [hours, minutes] = (a.time && a.chapter === chapter ? a.time : CHAPTERS[chapter].time).split(":").map(Number) as [number, number];
  return {
    chapter,
    clock: hours * 60 + minutes,
    set: a.set, outfit: u < 0.5 ? a.outfit : b.outfit,
    x, y, z, yaw, walked, weights,
    camera: { position: lerp3(camA.position, camB.position, e), target: lerp3(camA.target, camB.target, e), fov: lerp(camA.fov, camB.fov, e) },
    light: { from: LIGHTS[a.light], to: LIGHTS[b.light], mix: e },
    props,
  };
}

