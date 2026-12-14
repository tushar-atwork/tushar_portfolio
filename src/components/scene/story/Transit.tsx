"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";

/** The ride to and from work: a metro car and a bus, built from simple shapes. */
type Vec = [number, number, number];

function Box({ size, at, color, glow = false }: { size: Vec; at: Vec; color: string; glow?: boolean }) {
  return (
    <mesh position={at} castShadow={!glow} receiveShadow={!glow}>
      <boxGeometry args={size} />
      {glow ? <meshBasicMaterial color={color} /> : <meshStandardMaterial color={color} roughness={0.8} />}
    </mesh>
  );
}

const WINDOWS = [-2.4, 0, 2.4];
/** Keeps `value` moving through the range -half..half. */
const wrap = (value: number, half: number) => ((((value + half) % (half * 2)) + half * 2) % (half * 2)) - half;

function useReducedMotion() {
  const still = useRef(false);
  useEffect(() => { still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches; }, []);
  return still;
}

/** A wall with three window openings; whatever is behind it shows through. */
function Wall({ z, color }: { z: number; color: string }) {
  return (
    <>
      <Box size={[9, 0.85, 0.08]} at={[0, 0.425, z]} color={color} />
      <Box size={[9, 0.65, 0.08]} at={[0, 2.375, z]} color={color} />
      {[-4, -1.2, 1.2, 4].map((x) => <Box key={x} size={[Math.abs(x) > 2 ? 1.2 : 0.55, 1.2, 0.08]} at={[x, 1.45, z]} color={color} />)}
    </>
  );
}

export function Metro() {
  const car = useRef<Group>(null);
  const lights = useRef<Group>(null);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    if (still.current) return;
    const t = clock.elapsedTime;
    if (car.current) car.current.rotation.z = Math.sin(t * 1.7) * 0.006;
    lights.current?.children.forEach((light, i) => { light.position.x = wrap(i * 1.3 - t * 6, 4.5); });
  });
  return (
    <group ref={car}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 5]} />
        <meshStandardMaterial color="#4b4f5e" />
      </mesh>
      <Wall z={-1.4} color="#d9dde6" />
      {/* Tunnel lights rushing past outside. */}
      <Box size={[9, 1.6, 0.02]} at={[0, 1.45, -2.1]} color="#10131f" glow />
      <group ref={lights}>
        {Array.from({ length: 7 }, (_, i) => <Box key={i} size={[0.45, 0.05, 0.01]} at={[i * 1.3 - 4.5, 1.2 + (i % 3) * 0.3, -2]} color={i % 2 ? "#ffd27a" : "#8fd8ff"} glow />)}
      </group>
      {WINDOWS.map((x) => <Box key={x} size={[1.85, 0.05, 0.1]} at={[x, 1.45, -1.34]} color="#9aa1b2" />)}
      {/* Bench, pole, rail and ceiling strip. */}
      {[-2.4, 2.4].map((x) => (
        <group key={x}>
          <Box size={[1.9, 0.12, 0.5]} at={[x, 0.45, -1.05]} color="#2f7d8c" />
          <Box size={[1.9, 0.5, 0.1]} at={[x, 0.78, -1.3]} color="#2f7d8c" />
        </group>
      ))}
      <Box size={[0.05, 2.5, 0.05]} at={[0.38, 1.25, -0.05]} color="#f2c14e" />
      <Box size={[9, 0.04, 0.04]} at={[0, 2.02, -0.2]} color="#c9ced9" />
      <Box size={[9, 0.06, 0.25]} at={[0, 2.62, -0.6]} color="#f4f8ff" glow />
      <pointLight position={[0.5, 2.3, 0.8]} color="#eaf2ff" intensity={4} distance={6} />
    </group>
  );
}

export function Bus() {
  const city = useRef<Group>(null);
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    if (still.current) return;
    const t = clock.elapsedTime;
    city.current?.children.forEach((block, i) => { block.position.x = wrap(i * 0.95 - t * 2.4, 6); });
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, 5]} />
        <meshStandardMaterial color="#3d3a44" />
      </mesh>
      <Wall z={-1.15} color="#c8553d" />
      {/* City blocks sliding by. */}
      <group ref={city}>
        {Array.from({ length: 13 }, (_, i) => {
          const h = 1.2 + ((i * 7) % 5) * 0.28;
          return (
            <group key={i} position={[i * 0.95 - 6, 0, -2.9]}>
              <Box size={[0.8, h, 0.4]} at={[0, h / 2, 0]} color={["#4a5578", "#6b5b7f", "#3f6172"][i % 3]!} />
              {[0.55, 0.9, 1.25].filter((y) => y < h - 0.1).map((y) => <Box key={y} size={[0.5, 0.1, 0.01]} at={[0, y, 0.21]} color="#ffd98a" glow />)}
            </group>
          );
        })}
      </group>
      {/* His seat and the ones around it. */}
      {[-1.9, -0.33, 1.25].map((x) => (
        <group key={x}>
          <Box size={[0.55, 0.1, 0.5]} at={[x, 0.41, -0.4]} color="#33415e" />
          <Box size={[0.55, 0.75, 0.1]} at={[x, 0.83, -0.72]} color="#33415e" />
          <Box size={[0.08, 0.36, 0.4]} at={[x, 0.18, -0.42]} color="#23232a" />
        </group>
      ))}
      <Box size={[9, 0.04, 0.04]} at={[0, 2.05, -0.3]} color="#f2c14e" />
      <pointLight position={[0.3, 2.2, 0.9]} color="#ffd9a8" intensity={4} distance={6} />
    </group>
  );
}
