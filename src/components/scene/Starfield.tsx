"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Points } from "three";
import { useUniverseStore } from "@/lib/universe/store";
import { PALETTE } from "./palette";

/** Small deterministic PRNG so the same stars appear on every visit (and in tests). */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Starfield({ count }: { count: number }) {
  const ref = useRef<Points>(null);
  const theme = useUniverseStore((s) => s.theme);
  const positions = useMemo(() => {
    const rand = mulberry32(1337);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Points on a shell between 25 and 80 units out, away from the nodes.
      const r = 25 + rand() * 55;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, [count]);

  useFrame((_, delta) => {
    if (ref.current && !useUniverseStore.getState().reducedMotion) ref.current.rotation.y += delta * 0.01;
  });

  if (count === 0) return null;
  const p = PALETTE[theme];
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={p.star} size={0.18} sizeAttenuation transparent opacity={p.starOpacity} depthWrite={false} />
    </points>
  );
}
