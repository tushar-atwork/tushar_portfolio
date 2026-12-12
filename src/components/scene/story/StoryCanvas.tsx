"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { Color, MathUtils, type AmbientLight, type DirectionalLight, type PerspectiveCamera } from "three";
import type { ChapterId } from "@/lib/story/config";
import { storyStore } from "@/lib/story/store";
import { sample, type Frame } from "@/lib/story/timeline";
import { Apartment } from "./Apartment";
import { Character } from "./Character";

/**
 * The single 3D canvas. This folder is the ONLY code allowed to import Three.js /
 * R3F, and it is only loaded through a dynamic import after a device check.
 */
function Director({ ids, frameRef, shadows }: { ids: ChapterId[]; frameRef: RefObject<Frame>; shadows: boolean }) {
  const story = useRef<number | null>(null);
  const sun = useRef<DirectionalLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const colours = useRef({ sky: new Color(), sun: new Color(), other: new Color() });

  useFrame(({ camera, size, scene, gl }, rawDelta) => {
    const target = storyStore.target;
    // A long jump (a shortcut) cuts and fades; ordinary scrolling is smoothed.
    if (story.current === null || Math.abs(target - story.current) > 1.25) {
      if (story.current !== null) gl.domElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
      story.current = target;
    } else story.current = MathUtils.damp(story.current, target, 6, Math.min(rawDelta, 0.25));
    if (Math.abs(story.current - target) < 0.002) story.current = target;

    const frame = sample(ids, story.current);
    frameRef.current = frame;

    const view = camera as PerspectiveCamera;
    view.position.set(...frame.camera.position);
    view.lookAt(...frame.camera.target);
    view.fov = frame.camera.fov * (size.width / size.height < 1 ? 1.35 : 1);
    // Wide screens: keep the subject to the right of the text column.
    if (size.width > 720) view.setViewOffset(size.width, size.height, -size.width * 0.19, 0, size.width, size.height);
    else view.clearViewOffset();
    view.updateProjectionMatrix();

    const { from, to, mix } = frame.light;
    const c = colours.current;
    c.sky.set(from.sky).lerp(c.other.set(to.sky), mix);
    c.sun.set(from.sun).lerp(c.other.set(to.sun), mix);
    if (scene.background instanceof Color) scene.background.copy(c.sky);
    if (sun.current) { sun.current.color.copy(c.sun); sun.current.intensity = MathUtils.lerp(from.sunIntensity, to.sunIntensity, mix); }
    if (ambient.current) ambient.current.intensity = MathUtils.lerp(from.ambient, to.ambient, mix);

    // Read by the browser tests.
    const state = [frame.x, frame.z, ...frame.camera.position].map((n) => n.toFixed(1)).join(",");
    if (gl.domElement.dataset.state !== state) gl.domElement.dataset.state = state;
    const at = story.current.toFixed(2);
    if (gl.domElement.dataset.story !== at) gl.domElement.dataset.story = at;
    const settled = String(story.current === target);
    if (gl.domElement.dataset.settled !== settled) gl.domElement.dataset.settled = settled;
  });

  return (
    <>
      <color attach="background" args={["#1b2350"]} />
      <ambientLight ref={ambient} />
      <directionalLight ref={sun} position={[-3, 6, 4]} castShadow={shadows} shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-6} />
    </>
  );
}

export default function StoryCanvas({ ids, projectCount, lowPower, onContextLost }: { ids: ChapterId[]; projectCount: number; lowPower: boolean; onContextLost: () => void }) {
  const frameRef = useRef<Frame>(sample(ids, storyStore.target));
  return (
    <Canvas
      flat
      shadows={lowPower ? false : "percentage"}
      camera={{ position: [0, 3, 6], fov: 38, near: 0.1, far: 60 }}
      dpr={lowPower ? 1 : [1, 1.5]}
      gl={{ antialias: !lowPower, alpha: false, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => {
        // R3F drops the context on purpose after unmounting; only a canvas still on the page has really failed.
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (gl.domElement.isConnected) onContextLost(); });
      }}
    >
      <Director ids={ids} frameRef={frameRef} shadows={!lowPower} />
      <Apartment frameRef={frameRef} projectCount={Math.min(6, projectCount)} />
      <Character frameRef={frameRef} />
    </Canvas>
  );
}
