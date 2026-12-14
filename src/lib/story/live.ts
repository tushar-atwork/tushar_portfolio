/**
 * The two moments that are not part of the scrolled day: what is happening right
 * now (top of the page) and the voice introduction. Both override a story frame.
 */
import type { Activity } from "../routine.ts";
import { STATIONS } from "./world.ts";
import { CAMERAS, LIGHTS, type Frame, type Pose, type Props } from "./timeline.ts";

export type SceneMode = "story" | "intro" | Activity;

const PROPS: Props = { curtains: 1, phone: 0, lid: 0, lamp: 0, holo: 0, gallery: 0, duvet: 0, board: 1 };
const INTRO_AT = { x: 2.6, z: 0.7 };

/** Day and night tint for the hour (minutes since midnight). */
function lightFor(minutes: number): keyof typeof LIGHTS {
  const hour = minutes / 60;
  if (hour >= 5 && hour < 7) return "sunrise";
  if (hour >= 7 && hour < 11) return "morning";
  if (hour >= 11 && hour < 15) return "noon";
  if (hour >= 15 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 19) return "evening";
  if (hour >= 19 && hour < 20) return "dusk";
  return "night";
}

export function sceneFrame(
  base: Frame,
  mode: Exclude<SceneMode, "story">,
  { minutes, intro, push }: { minutes: number; intro: "wave" | "talk" | "idle" | null; push: number },
): Frame {
  const name = lightFor(minutes);
  // The character is the point of these views, so night is lifted a little.
  const light = { ...LIGHTS[name], ambient: Math.max(0.75, LIGHTS[name].ambient) };
  const lamp = name === "night" || name === "dusk" || name === "evening" ? 1 : 0;
  const frame: Frame = { ...base, set: "home", outfit: "casual", y: 0, walked: 0, clock: minutes, light: { from: light, to: light, mix: 0 }, props: { ...PROPS } };

  if (mode === "intro") {
    const pose: Pose = intro === "wave" ? "wave" : intro === "talk" ? "talk" : "stand";
    return {
      ...frame, ...INTRO_AT, yaw: 0, weights: { [pose]: 1 },
      camera: { position: [INTRO_AT.x, 1.6, 4.4 - push * 0.9], target: [INTRO_AT.x, 1.15, INTRO_AT.z], fov: 38 },
    };
  }
  if (mode === "gym") {
    return { ...frame, set: "gym", outfit: "gym", x: 0, z: 0.2, yaw: 0.45, weights: { lift: 1 }, camera: CAMERAS.gym };
  }
  // At the desk: typing during working hours, sitting back otherwise.
  return {
    ...frame, x: STATIONS.desk.at[0], z: STATIONS.desk.at[1], yaw: Math.PI, weights: { [mode === "typing" ? "type" : "sit"]: 1 },
    camera: CAMERAS.desk, props: { ...PROPS, lid: 1, lamp },
  };
}
