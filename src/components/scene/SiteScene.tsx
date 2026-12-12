"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { MathUtils, type PerspectiveCamera } from "three";
import { Bloom } from "./Bloom";
import { Core } from "./Core";
import { ParticleField } from "./ParticleField";
import { Tunnel } from "./Tunnel";
import { useWorld, type World } from "./world";

/**
 * The 3D world behind the page. This folder is the ONLY code allowed to import
 * Three.js / R3F, and it is only loaded through a dynamic import after the
 * visitor's device has been checked (see components/effects/site-effects).
 */
function CameraRig({ worldRef }: { worldRef: RefObject<World> }) {
  const lastScroll = useRef<number | null>(null);
  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const w = worldRef.current;
    const camera = state.camera as PerspectiveCamera;
    const y = window.scrollY;
    const speed = lastScroll.current === null ? 0 : (y - lastScroll.current) / Math.max(delta, 0.001) / 4000;
    lastScroll.current = y;
    w.velocity = MathUtils.damp(w.velocity, MathUtils.clamp(speed, -1, 1), 5, delta);

    const pointer = w.pointer.x > 2 ? { x: 0, y: 0 } : w.pointer;
    camera.position.x = MathUtils.damp(camera.position.x, pointer.x * 0.7, 2, delta);
    camera.position.y = MathUtils.damp(camera.position.y, pointer.y * 0.45, 2, delta);
    camera.lookAt(0, 0, 0);
    camera.rotation.z += w.velocity * 0.05;
    // A fast scroll stretches the view, like accelerating.
    camera.fov = 45 + Math.abs(w.velocity) * 16;
    camera.updateProjectionMatrix();

    if (!w.drag) {
      w.spin.x = MathUtils.damp(w.spin.x, 0, 1.2, delta);
      w.spin.y = MathUtils.damp(w.spin.y, 0, 0.6, delta);
    }
  });
  return null;
}

export default function SiteScene({ monogram, lowPower, onContextLost }: { monogram: string; lowPower: boolean; onContextLost: () => void }) {
  const worldRef = useWorld();
  return (
    <Canvas
      flat
      camera={{ position: [0, 0, 12], fov: 45, near: 0.1, far: 130 }}
      dpr={lowPower ? 1 : [1, 1.5]}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      // The canvas never takes input; the scene listens on the window instead, so the page stays clickable.
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => {
        // R3F drops the context on purpose after unmounting; only a canvas still on the page has really failed.
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (gl.domElement.isConnected) onContextLost(); });
      }}
    >
      <color attach="background" args={["#07041a"]} />
      <CameraRig worldRef={worldRef} />
      <Tunnel worldRef={worldRef} gates={lowPower ? 14 : 24} streaks={lowPower ? 140 : 420} />
      <Core worldRef={worldRef} detail={lowPower ? 18 : 40} />
      <ParticleField worldRef={worldRef} count={lowPower ? 2200 : 6000} monogram={monogram} />
      {!lowPower && <Bloom />}
    </Canvas>
  );
}
