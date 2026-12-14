/**
 * What each pose touches. Hands and feet are targets in the character's own
 * space (x to their left, y above the floor, z forward, in metres), taken from
 * the furniture they rest on. The scene solves the arm and leg joints to reach
 * them, so a pose stays on its chair or keyboard wherever the station is.
 *
 * Standing, walking and waving have no entry: the model's own clips play them.
 */
import type { Pose } from "./timeline.ts";

export type Vec3 = readonly [number, number, number];
export type Limb = "handL" | "handR" | "footL" | "footR";

/** Model measurements (public/models/developer.glb), used by the poses and checked by the tests. */
export const BODY = { hip: 0.92, shoulder: [0.154, 0.5, 0.064] as Vec3, arm: 0.418 };

type PoseDef = {
  /** Height of the hips; standing when left out. */
  hip?: number;
  lie?: number;
  torso?: number;
  head?: number;
  handL?: Vec3; handR?: Vec3; footL?: Vec3; footR?: Vec3;
  /** 0 to 1: hands turned palm-down with the fingers forward. */
  palms?: number;
  /** 0 to 1: fingers closed round something. */
  grip?: number;
};

const feet = (forward: number): Pick<PoseDef, "footL" | "footR"> => ({ footL: [0.13, 0.035, forward], footR: [-0.13, 0.035, forward] });
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Chair seats are 0.42 to 0.44 m high; the hips sit a little above them. */
const CHAIR = { hip: 0.48, ...feet(0.43) };
const LAP = { handL: [0.13, 0.66, 0.26] as Vec3, handR: [-0.13, 0.66, 0.26] as Vec3 };

/** `t` is the running clock in seconds (small idle movements); `curtains` how far they are open. */
export function poseDef(pose: Pose, t: number, curtains: number): PoseDef | null {
  const wave = (speed: number, phase = 0) => Math.sin(t * speed + phase);
  switch (pose) {
    case "sit": return { ...CHAIR, ...LAP };
    // Desk top 0.75 m, laptop keys just above it.
    case "type": return { ...CHAIR, torso: 0.16, head: 0.14, palms: 1, handL: [0.1, 0.815 + 0.008 * wave(13), 0.37], handR: [-0.1, 0.815 + 0.008 * wave(13, 2), 0.37] };
    case "eat": {
      const bite = clamp01(0.5 + 1.4 * wave(1.5));
      return { ...CHAIR, torso: 0.2, head: 0.16, handL: [0.17, 0.8, 0.34], handR: mix([-0.1, 0.83, 0.4], [-0.06, 1.08, 0.26], bite) };
    }
    case "gesture": return { ...CHAIR, head: -0.08, handL: [0.26 + 0.04 * wave(1.6), 1.12 + 0.05 * wave(1.2), 0.36], handR: [-0.26 - 0.04 * wave(1.6, 1.5), 1.1 + 0.05 * wave(1.2, 2), 0.36] };
    case "point": return { ...CHAIR, head: -0.05, handL: LAP.handL, handR: [-0.36, 1.15, 0.34] };
    case "phone": return { hip: 0.52, ...feet(0.43), head: 0.32, grip: 0.5, palms: 0.85, handL: [0.13, 0.91, 0.26], handR: [-0.09, 0.95, 0.29] };
    // Sitting on the side of the bed.
    case "perch": return { hip: 0.62, ...feet(0.4), head: 0.14, handL: [0.15, 0.77, 0.24], handR: [-0.15, 0.77, 0.24] };
    case "sleep": return { hip: 0.62, lie: 1 };
    case "stretch": return { torso: -0.1, head: -0.25, handL: [0.36, 1.74, 0.04], handR: [-0.36, 1.74, 0.04] };
    case "curtain": {
      const apart = 0.05 + 0.22 * curtains;
      return { head: -0.04, grip: 0.8, handL: [apart, 1.44, 0.4], handR: [-apart, 1.44, 0.4] };
    }
    case "reach": return { torso: 0.12, head: 0.12, handR: [-0.06, 1.18, 0.44] };
    case "brush": return { head: 0.06, grip: 1, handR: [-0.13 + 0.025 * wave(11), 1.52, 0.22] };
    case "sip": return { head: -0.06, grip: 0.8, handR: mix([-0.14, 1.26, 0.3], [-0.07, 1.47, 0.23], clamp01(0.5 + wave(0.9))) };
    case "write": return { grip: 0.8, handR: [-0.2 + 0.07 * wave(2.3), 1.48 + 0.05 * wave(3.7), 0.4] };
    case "talk": return { head: 0.04 * wave(3.6), handL: [0.19, 1.12 + 0.05 * wave(2.4), 0.27], handR: [-0.19, 1.12 + 0.06 * wave(3.1, 1), 0.28] };
    case "lift": {
      const curl = (phase: number) => 0.5 - 0.5 * Math.cos(t * 2.6 + phase);
      return { grip: 1, handL: mix([0.23, 1.02, 0.09], [0.18, 1.32, 0.23], curl(0)), handR: mix([-0.23, 1.02, 0.09], [-0.18, 1.32, 0.23], curl(Math.PI)) };
    }
    // Left hand on the metro pole, phone in the right.
    case "ride": return { head: 0.2, grip: 1, handL: [0.374, 1.55, 0.083], handR: [-0.1, 1.22, 0.28] };
    case "dress": return { head: 0.2, handL: [0.05 + 0.02 * wave(2), 1.3 + 0.02 * wave(2.7), 0.25], handR: [-0.05 - 0.02 * wave(2, 1), 1.27, 0.25] };
    default: return null;
  }
}

export type Blend = {
  hip: number; lie: number; torso: number; head: number; palms: number; grip: number;
  limbs: Record<Limb, { weight: number; at: [number, number, number] }>;
};

const LIMBS: Limb[] = ["handL", "handR", "footL", "footR"];

/** The poses of a frame combined by weight. A limb only follows the poses that place it. */
export function blendPoses(weights: Partial<Record<Pose, number>>, t: number, curtains: number): Blend {
  const out: Blend = {
    hip: 0, lie: 0, torso: 0, head: 0, palms: 0, grip: 0,
    limbs: { handL: { weight: 0, at: [0, 0, 0] }, handR: { weight: 0, at: [0, 0, 0] }, footL: { weight: 0, at: [0, 0, 0] }, footR: { weight: 0, at: [0, 0, 0] } },
  };
  let total = 0;
  for (const [pose, w] of Object.entries(weights) as [Pose, number][]) {
    if (w <= 0) continue;
    const def = poseDef(pose, t, curtains);
    total += w;
    out.hip += w * (def?.hip ?? BODY.hip);
    if (!def) continue;
    out.lie += w * (def.lie ?? 0);
    out.torso += w * (def.torso ?? 0);
    out.head += w * (def.head ?? 0);
    out.palms += w * (def.palms ?? 0);
    out.grip += w * (def.grip ?? 0);
    for (const limb of LIMBS) {
      const at = def[limb];
      if (!at) continue;
      const target = out.limbs[limb];
      target.weight += w;
      for (let i = 0; i < 3; i++) target.at[i as 0] += w * at[i as 0];
    }
  }
  if (total === 0) out.hip = BODY.hip;
  for (const limb of LIMBS) {
    const target = out.limbs[limb];
    if (target.weight > 0) for (let i = 0; i < 3; i++) target.at[i as 0] /= target.weight;
    target.weight = Math.min(1, target.weight);
  }
  return out;
}
