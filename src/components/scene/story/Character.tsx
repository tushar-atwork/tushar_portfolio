"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import type { Group } from "three";
import type { Frame, Pose } from "@/lib/story/timeline";

/**
 * PLACEHOLDER stylised character, built from simple shapes. It will be replaced
 * by the customised rigged model; the poses here stand in for animation clips and
 * are crossfaded by weight in the same way.
 *
 * Angles are in radians. For limbs a negative x rotation swings forward.
 */
type Joints = {
  hipY: number; torso: number; head: number; lie: number; eyes: number;
  armL: number; elbowL: number; armR: number; elbowR: number; spread: number;
  legL: number; kneeL: number; legR: number; kneeR: number;
};

const STAND: Joints = { hipY: 0.92, torso: 0, head: 0, lie: 0, eyes: 1, armL: 0, elbowL: -0.1, armR: 0, elbowR: -0.1, spread: 0.08, legL: 0, kneeL: 0, legR: 0, kneeR: 0 };
const SIT: Joints = { ...STAND, hipY: 0.56, armL: -0.35, elbowL: -0.7, armR: -0.35, elbowR: -0.7, legL: -1.55, kneeL: 1.55, legR: -1.55, kneeR: 1.55 };

const POSE: Record<Pose, Joints> = {
  stand: STAND,
  walk: STAND,
  sit: SIT,
  type: { ...SIT, torso: 0.14, head: 0.12, armL: -0.55, elbowL: -1.05, armR: -0.55, elbowR: -1.05 },
  sleep: { ...STAND, hipY: 0.14, lie: 1, eyes: 0, spread: 0.18 },
  reach: { ...STAND, armR: -1.9, elbowR: -0.35, head: -0.08 },
  brush: { ...STAND, head: 0.06, armR: -0.85, elbowR: -2.0, spread: 0.02 },
  sip: { ...STAND, armR: -0.75, elbowR: -1.75, head: -0.06 },
  write: { ...STAND, armR: -1.6, elbowR: -0.55 },
  eat: { ...SIT, torso: 0.1, head: 0.15, armR: -0.9, elbowR: -1.4 },
  gesture: { ...SIT, head: -0.1, armL: -1.25, elbowL: -0.5, armR: -1.25, elbowR: -0.5, spread: 0.3 },
  point: { ...SIT, head: -0.05, armR: -1.55, elbowR: -0.1 },
  stretch: { ...STAND, torso: -0.12, head: -0.25, armL: -2.9, armR: -2.9, spread: 0.45 },
};

const SKIN = "#c9956f", HAIR = "#241a17", SHIRT = "#4f6d8f", JEANS = "#2f3a4f", SHOE = "#e8e6e1";

function Part({ size, at, color }: { size: [number, number, number]; at: [number, number, number]; color: string }) {
  return (
    <mesh position={at} castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

export function Character({ frameRef }: { frameRef: RefObject<Frame> }) {
  const root = useRef<Group>(null);

  useFrame(({ clock }) => {
    const frame = frameRef.current;
    const body = root.current;
    if (!body) return;
    const part = (name: string) => body.getObjectByName(name);
    const t = clock.elapsedTime;

    // Crossfade: every joint is the weighted sum of the active poses.
    const keys = Object.keys(STAND) as (keyof Joints)[];
    const j = Object.fromEntries(keys.map((k) => [k, 0])) as Joints;
    let total = 0;
    for (const [pose, weight] of Object.entries(frame.weights) as [Pose, number][]) {
      total += weight;
      for (const k of keys) j[k] += POSE[pose][k] * weight;
    }
    if (total > 0) for (const k of keys) j[k] /= total;

    const w = (pose: Pose) => frame.weights[pose] ?? 0;
    const step = (frame.walked / 0.62) * Math.PI; // one step per 62 cm, tied to distance so feet do not slide
    const swing = Math.sin(step) * 0.6 * w("walk");
    j.legL += swing; j.legR -= swing;
    j.kneeL += Math.max(0, -Math.sin(step)) * 0.7 * w("walk");
    j.kneeR += Math.max(0, Math.sin(step)) * 0.7 * w("walk");
    j.armL -= swing * 0.7; j.armR += swing * 0.7;
    j.hipY += Math.abs(Math.cos(step)) * 0.03 * w("walk");

    // Small life while the visitor is not scrolling.
    j.elbowL += Math.sin(t * 13) * 0.07 * w("type");
    j.elbowR += Math.sin(t * 13 + 2) * 0.07 * w("type");
    j.elbowR += Math.sin(t * 11) * 0.12 * w("brush") + Math.sin(t * 2.2) * 0.3 * w("eat") + Math.sin(t * 6) * 0.12 * w("write");
    j.armL += Math.sin(t * 1.6) * 0.15 * w("gesture");
    j.armR += Math.sin(t * 1.6 + 1.5) * 0.15 * w("gesture");

    body.position.set(frame.x, frame.y, frame.z);
    body.rotation.set(0, frame.yaw, 0);
    part("hips")?.position.set(0, j.hipY, 0);
    part("hips")?.rotation.set((-Math.PI / 2) * j.lie, 0, 0);
    part("torso")?.rotation.set(j.torso, 0, 0);
    part("torso")?.scale.setScalar(1 + Math.sin(t * 1.8) * 0.008);
    part("head")?.rotation.set(j.head, 0, 0);
    part("eyes")?.scale.set(1, j.eyes < 0.5 || Math.sin(t * 0.9) > 0.995 ? 0.15 : 1, 1);
    part("armL")?.rotation.set(j.armL, 0, j.spread);
    part("armR")?.rotation.set(j.armR, 0, -j.spread);
    part("elbowL")?.rotation.set(j.elbowL, 0, 0);
    part("elbowR")?.rotation.set(j.elbowR, 0, 0);
    part("legL")?.rotation.set(j.legL, 0, 0);
    part("legR")?.rotation.set(j.legR, 0, 0);
    part("kneeL")?.rotation.set(j.kneeL, 0, 0);
    part("kneeR")?.rotation.set(j.kneeR, 0, 0);
  });

  return (
    <group ref={root}>
      <group name="hips">
        <Part size={[0.34, 0.16, 0.22]} at={[0, 0, 0]} color={JEANS} />
        <group name="torso">
          <Part size={[0.4, 0.5, 0.24]} at={[0, 0.33, 0]} color={SHIRT} />
          <group name="head" position={[0, 0.62, 0]}>
            <Part size={[0.12, 0.08, 0.12]} at={[0, -0.02, 0]} color={SKIN} />
            <Part size={[0.3, 0.3, 0.28]} at={[0, 0.16, 0]} color={SKIN} />
            <Part size={[0.33, 0.1, 0.31]} at={[0, 0.34, -0.01]} color={HAIR} />
            <Part size={[0.33, 0.22, 0.08]} at={[0, 0.22, -0.13]} color={HAIR} />
            <group name="eyes" position={[0, 0.18, 0.145]}>
              <Part size={[0.045, 0.045, 0.01]} at={[-0.065, 0, 0]} color={HAIR} />
              <Part size={[0.045, 0.045, 0.01]} at={[0.065, 0, 0]} color={HAIR} />
            </group>
          </group>
          {(["L", "R"] as const).map((side) => (
            <group key={side} name={`arm${side}`} position={[side === "L" ? 0.255 : -0.255, 0.53, 0]}>
              <Part size={[0.11, 0.3, 0.12]} at={[0, -0.13, 0]} color={SHIRT} />
              <group name={`elbow${side}`} position={[0, -0.28, 0]}>
                <Part size={[0.09, 0.26, 0.1]} at={[0, -0.12, 0]} color={SKIN} />
                <Part size={[0.1, 0.09, 0.11]} at={[0, -0.29, 0]} color={SKIN} />
              </group>
            </group>
          ))}
        </group>
        {(["L", "R"] as const).map((side) => (
          <group key={side} name={`leg${side}`} position={[side === "L" ? 0.1 : -0.1, -0.02, 0]}>
            <Part size={[0.15, 0.44, 0.16]} at={[0, -0.21, 0]} color={JEANS} />
            <group name={`knee${side}`} position={[0, -0.43, 0]}>
              <Part size={[0.13, 0.42, 0.14]} at={[0, -0.2, 0]} color={JEANS} />
              <Part size={[0.14, 0.08, 0.26]} at={[0, -0.43, 0.06]} color={SHOE} />
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
