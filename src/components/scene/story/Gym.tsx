"use client";

import type { RefObject } from "react";
import type { Frame } from "@/lib/story/timeline";
import { WallClock } from "./WallClock";

/** Greybox gym corner: mat, bench with a barbell, dumbbell rack and warm accent lights. */
const WALL = "#4a3f4f", MAT = "#2d2a33", STEEL = "#b9b6c0", IRON = "#201d25", PAD = "#a33d3d";

type Vec = [number, number, number];
function Box({ size, at, color }: { size: Vec; at: Vec; color: string }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.75} />
    </mesh>
  );
}

function Dumbbell({ at }: { at: Vec }) {
  return (
    <group position={at}>
      <Box size={[0.3, 0.05, 0.05]} at={[0, 0, 0]} color={STEEL} />
      <Box size={[0.07, 0.17, 0.17]} at={[-0.16, 0, 0]} color={IRON} />
      <Box size={[0.07, 0.17, 0.17]} at={[0.16, 0, 0]} color={IRON} />
    </group>
  );
}

export function Gym({ frameRef }: { frameRef: RefObject<Frame> }) {
  return (
    <>
      <WallClock frameRef={frameRef} position={[-1.15, 1.85, -2.34]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial color={MAT} />
      </mesh>
      <Box size={[12, 2.8, 0.1]} at={[0, 1.4, -2.4]} color={WALL} />
      <Box size={[0.1, 2.8, 6]} at={[-3.4, 1.4, 0]} color={WALL} />

      {/* Bench and barbell */}
      <group position={[-1.6, 0, -0.5]} rotation={[0, 0.5, 0]}>
        <Box size={[0.4, 0.12, 1.3]} at={[0, 0.45, 0]} color={PAD} />
        <Box size={[0.34, 0.4, 0.08]} at={[0, 0.2, -0.5]} color={IRON} />
        <Box size={[0.34, 0.4, 0.08]} at={[0, 0.2, 0.5]} color={IRON} />
        <Box size={[0.06, 1.05, 0.06]} at={[-0.45, 0.52, -0.55]} color={STEEL} />
        <Box size={[0.06, 1.05, 0.06]} at={[0.45, 0.52, -0.55]} color={STEEL} />
        <Box size={[1.7, 0.05, 0.05]} at={[0, 1.05, -0.55]} color={STEEL} />
        <Box size={[0.08, 0.44, 0.44]} at={[-0.74, 1.05, -0.55]} color={IRON} />
        <Box size={[0.08, 0.44, 0.44]} at={[0.74, 1.05, -0.55]} color={IRON} />
      </group>

      {/* Dumbbell rack */}
      <group position={[0.7, 0, -1.9]}>
        {[-1.05, 1.05].map((x) => <Box key={x} size={[0.08, 1.1, 0.4]} at={[x, 0.55, 0]} color={IRON} />)}
        {[0.45, 0.95].map((y) => (
          <group key={y}>
            <Box size={[2.2, 0.05, 0.4]} at={[0, y, 0]} color={IRON} />
            {[-0.7, -0.23, 0.23, 0.7].map((x) => <Dumbbell key={x} at={[x, y + 0.11, 0]} />)}
          </group>
        ))}
      </group>

      {/* Warm accent lighting */}
      <Box size={[3, 0.06, 0.03]} at={[0.4, 2.2, -2.33]} color="#ff9a4a" />
      <pointLight position={[0.4, 2.1, -1.6]} color="#ff9a4a" intensity={6} distance={6} />
      <pointLight position={[-2.2, 2, 1]} color="#ff6a3d" intensity={3} distance={5} />
    </>
  );
}
