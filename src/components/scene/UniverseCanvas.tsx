"use client";

import { Canvas } from "@react-three/fiber";
import type { SceneConfig } from "@/lib/universe/nodes";
import { useUniverseStore } from "@/lib/universe/store";
import { CameraRig } from "./CameraRig";
import { LabelProjector } from "./LabelProjector";
import { Nodes } from "./Nodes";
import { PALETTE } from "./palette";
import { Starfield } from "./Starfield";

/**
 * The 3D Digital Universe. This file and its siblings are the ONLY code allowed
 * to import Three.js / R3F, and they are only ever loaded through a dynamic
 * import after the visitor's device has been checked (see UniverseShell).
 */
export default function UniverseCanvas({ config, lowPower, onContextLost }: { config: SceneConfig; lowPower: boolean; onContextLost: () => void }) {
  const nodes = useUniverseStore((s) => s.nodes);
  const theme = useUniverseStore((s) => s.theme);
  const focusNode = useUniverseStore((s) => s.focusNode);
  const p = PALETTE[theme];
  // Fewer stars on small or low-power devices.
  const stars = lowPower ? Math.floor(config.starCount / 2) : config.starCount;

  return (
    <Canvas
      camera={{ position: [0, 0, config.cameraDistance], fov: config.cameraFov, near: 0.1, far: 250 }}
      dpr={lowPower ? 1 : [1, 1.5]}
      gl={{ antialias: !lowPower, powerPreference: "high-performance", alpha: false }}
      onCreated={({ gl }) => {
        // R3F drops the context on purpose after unmounting; only a canvas still on the page has really failed.
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (gl.domElement.isConnected) onContextLost(); });
      }}
      onPointerMissed={() => focusNode(null)}
    >
      <color attach="background" args={[p.background]} />
      <ambientLight intensity={p.ambient} />
      <pointLight position={[0, 0, 0]} intensity={60} distance={40} decay={2} />
      <pointLight position={[10, 10, 12]} intensity={0.8} />
      <CameraRig distance={config.cameraDistance} fov={config.cameraFov} />
      <Starfield count={stars} />
      <Nodes nodes={nodes} />
      <LabelProjector />
    </Canvas>
  );
}
