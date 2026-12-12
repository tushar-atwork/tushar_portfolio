"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { AdditiveBlending, Color, MathUtils, Object3D, type InstancedMesh, type LineSegments } from "three";
import { mulberry32 } from "@/lib/universe/field-shapes";
import type { World } from "./world";

const FAR = -90;
const NEAR = 10;
const DEPTH = NEAR - FAR;
const CYAN = new Color("#1ef0ff");
const MAGENTA = new Color("#ff2bd6");

/** Hexagonal gates and light streaks rushing past; scrolling throws you forward. */
export function Tunnel({ worldRef, gates, streaks }: { worldRef: RefObject<World>; gates: number; streaks: number }) {
  const hexes = useRef<InstancedMesh>(null);
  const lines = useRef<LineSegments>(null);
  const travel = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);

  const seeds = useMemo(() => {
    const rand = mulberry32(2024);
    return Array.from({ length: streaks }, () => {
      const angle = rand() * Math.PI * 2, radius = 3.5 + rand() * 12;
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: rand() * DEPTH, pace: 0.6 + rand() };
    });
  }, [streaks]);
  const vertices = useMemo(() => new Float32Array(streaks * 6), [streaks]);
  const tints = useMemo(() => {
    const arr = new Float32Array(streaks * 6);
    seeds.forEach((_, i) => {
      const c = i % 3 === 0 ? MAGENTA : CYAN;
      arr.set([c.r, c.g, c.b, 0, 0, 0], i * 6); // bright head, fading tail
    });
    return arr;
  }, [seeds, streaks]);

  // Instance colours must exist before the first frame compiles the material.
  useEffect(() => {
    const mesh = hexes.current;
    if (!mesh) return;
    for (let i = 0; i < gates; i++) mesh.setColorAt(i, CYAN);
  }, [gates]);

  useFrame((state, rawDelta) => {
    const mesh = hexes.current, trail = lines.current;
    if (!mesh || !trail) return;
    const delta = Math.min(rawDelta, 0.05);
    const speed = 2.2 + Math.abs(worldRef.current.velocity) * 45;
    travel.current += delta * speed * (worldRef.current.velocity < -0.02 ? -1 : 1);
    const wrap = (z: number) => FAR + MathUtils.euclideanModulo(z, DEPTH);

    for (let i = 0; i < gates; i++) {
      const z = wrap((i / gates) * DEPTH + travel.current);
      dummy.position.set(0, 0, z);
      dummy.rotation.set(0, 0, z * 0.025 + state.clock.elapsedTime * 0.05);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Gates fade in from the distance and out again before they reach the camera.
      const fade = MathUtils.smoothstep(z, FAR, -25) * (1 - MathUtils.smoothstep(z, -8, 4));
      mesh.setColorAt(i, color.copy(i % 4 === 0 ? MAGENTA : CYAN).multiplyScalar(fade * 0.2));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const position = trail.geometry.getAttribute("position");
    const length = 0.25 + speed * 0.09;
    seeds.forEach((s, i) => {
      const z = wrap(s.z + travel.current * s.pace);
      position.setXYZ(i * 2, s.x, s.y, z);
      position.setXYZ(i * 2 + 1, s.x, s.y, z - length * s.pace);
    });
    position.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={hexes} args={[undefined, undefined, gates]} frustumCulled={false}>
        <torusGeometry args={[10, 0.03, 4, 6]} />
        <meshBasicMaterial transparent depthWrite={false} blending={AdditiveBlending} />
      </instancedMesh>
      <lineSegments ref={lines} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[vertices, 3]} />
          <bufferAttribute attach="attributes-color" args={[tints, 3]} />
        </bufferGeometry>
        <lineBasicMaterial vertexColors transparent opacity={0.75} depthWrite={false} blending={AdditiveBlending} />
      </lineSegments>
    </>
  );
}
