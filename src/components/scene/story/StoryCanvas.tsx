"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef, type RefObject } from "react";
import { Color, MathUtils, Vector3, type Mesh, type AmbientLight, type DirectionalLight, type HemisphereLight, type PerspectiveCamera } from "three";
import type { ChapterId } from "@/lib/story/config";
import { play, setLoop } from "@/lib/sound/engine";
import { sceneFrame, type SceneMode } from "@/lib/story/live";
import { storyStore } from "@/lib/story/store";
import { sample, type Frame } from "@/lib/story/timeline";
import { Apartment } from "./Apartment";
import { Character } from "./Character";
import { Gym } from "./Gym";
import { Bus, Metro } from "./Transit";

/**
 * The single 3D canvas. This folder is the ONLY code allowed to import Three.js /
 * R3F, and it is only loaded through a dynamic import after a device check.
 */
function Director({ ids, frameRef, shadows, closeUp }: { ids: ChapterId[]; frameRef: RefObject<Frame>; shadows: boolean; closeUp: boolean }) {
  const story = useRef<number | null>(null);
  const sun = useRef<DirectionalLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const bounce = useRef<HemisphereLight>(null);
  const colours = useRef({ sky: new Color(), sun: new Color(), other: new Color() });
  /** The scene on screen (who is where, wearing what) and when a pending change takes over. */
  const shot = useRef<{ mode: SceneMode; set: string; outfit: string } | null>(null);
  const switchAt = useRef<number | null>(null);
  const introSince = useRef(0);
  const stillCamera = useRef(false);
  const corner = useRef(new Vector3());

  useEffect(() => {
    stillCamera.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Loops tied to the scene must not outlive it.
    return () => { for (const id of ["typing", "clank", "breath"] as const) setLoop(id, false); };
  }, []);

  useFrame(({ camera, size, scene, gl }, rawDelta) => {
    const target = storyStore.target;
    // A long jump (a shortcut) cuts and fades; ordinary scrolling is smoothed.
    let jumped = false;
    if (story.current === null || Math.abs(target - story.current) > 1.25) {
      jumped = story.current !== null;
      story.current = target;
    } else story.current = MathUtils.damp(story.current, target, 6, Math.min(rawDelta, 0.25));
    if (Math.abs(story.current - target) < 0.002) story.current = target;

    // Story, live routine or introduction.
    const mode: SceneMode = storyStore.intro ? "intro" : storyStore.live && storyStore.activity ? storyStore.activity : "story";
    const now = performance.now();
    if (mode === "intro" && shot.current?.mode !== "intro" && switchAt.current === null) introSince.current = now;
    let next = sample(ids, story.current, closeUp);
    if (mode !== "story") {
      // The push-in is slow and subtle, and left out for visitors who asked for less motion.
      const push = mode === "intro" && !stillCamera.current ? 1 - Math.exp(-(now - introSince.current) / 9000) : 0;
      next = sceneFrame(next, mode, { minutes: storyStore.minutes, intro: storyStore.intro, push });
    }

    // A change of place or clothes plays a transition and swaps in the middle of it.
    const was = shot.current;
    const changed = was !== null && (was.mode !== mode || was.set !== next.set || was.outfit !== next.outfit);
    if (changed && switchAt.current === null) {
      const travel = (set: string) => set === "metro" || set === "bus";
      const placeChanged = was.mode !== mode || was.set !== next.set;
      const steps: Keyframe[] = stillCamera.current || !placeChanged
        ? [{ opacity: 1 }, { opacity: placeChanged ? 0 : 0.35 }, { opacity: 1 }]
        : travel(was.set) || travel(next.set)
          // Travelling: the scene slides off to one side and the next slides in from the other.
          ? [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 100% 0 0)", offset: 0.48 }, { clipPath: "inset(0 0 0 100%)", offset: 0.52 }, { clipPath: "inset(0 0 0 0)" }]
          // Anywhere else: an iris closes on the old scene and opens on the new one.
          : [{ clipPath: "circle(100% at 70% 50%)" }, { clipPath: "circle(0% at 70% 50%)" }, { clipPath: "circle(100% at 70% 50%)" }];
      gl.domElement.animate(steps, { duration: 700, easing: "ease-in-out" });
      if (!placeChanged) play("whoosh");
      switchAt.current = now + 350;
    } else if (jumped && !changed) gl.domElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });

    // Until the middle of the transition the old scene stays as it was.
    if (switchAt.current === null || now >= switchAt.current) {
      switchAt.current = null;
      shot.current = { mode, set: next.set, outfit: next.outfit };
      frameRef.current = next;
    }
    const frame = frameRef.current;
    const onScreen = shot.current!;

    for (const name of ["gym", "metro", "bus"] as const) {
      const set = scene.getObjectByName(name);
      if (set) set.visible = frame.set === name;
    }
    const rooms = scene.getObjectByName("apartment");
    if (rooms) rooms.visible = frame.set === "home" || frame.set === "office";
    setLoop("typing", onScreen.mode !== "intro" && (frame.weights.type ?? 0) > 0.5);
    setLoop("clank", frame.set === "gym");
    setLoop("breath", frame.set === "gym");

    const view = camera as PerspectiveCamera;
    view.position.set(...frame.camera.position);
    view.lookAt(...frame.camera.target);
    view.fov = frame.camera.fov * (size.width / size.height < 1 ? 1.35 : 1);
    // Wide screens: keep the subject to the right of the text column.
    if (size.width > 720) view.setViewOffset(size.width, size.height, -size.width * 0.19, 0, size.width, size.height);
    else view.clearViewOffset();
    view.updateProjectionMatrix();

    // Where the desk screen lands in the window, so the page can zoom into it.
    storyStore.current = story.current;
    const panel = frame.set === "office" || frame.set === "home" ? scene.getObjectByName("deskScreen") as Mesh | undefined : undefined;
    if (panel) {
      view.updateMatrixWorld();
      panel.updateWorldMatrix(true, false);
      panel.geometry.computeBoundingBox();
      const { min, max } = panel.geometry.boundingBox!;
      const canvas = gl.domElement.getBoundingClientRect();
      const xs: number[] = [], ys: number[] = [];
      for (const [x, y] of [[min.x, min.y], [min.x, max.y], [max.x, min.y], [max.x, max.y]] as const) {
        corner.current.set(x, y, max.z).applyMatrix4(panel.matrixWorld).project(view);
        xs.push(canvas.left + ((corner.current.x + 1) / 2) * canvas.width);
        ys.push(canvas.top + ((1 - corner.current.y) / 2) * canvas.height);
      }
      storyStore.screen = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }

    const { from, to, mix } = frame.light;
    const c = colours.current;
    c.sky.set(from.sky).lerp(c.other.set(to.sky), mix);
    c.sun.set(from.sun).lerp(c.other.set(to.sun), mix);
    if (scene.background instanceof Color) scene.background.copy(c.sky);
    if (sun.current) { sun.current.color.copy(c.sun); sun.current.intensity = MathUtils.lerp(from.sunIntensity, to.sunIntensity, mix); }
    const fill = MathUtils.lerp(from.ambient, to.ambient, mix);
    // Part flat fill, part sky-over-floor light, so faces and furniture keep some shape.
    if (ambient.current) ambient.current.intensity = fill * 0.7;
    if (bounce.current) { bounce.current.color.copy(c.sky); bounce.current.intensity = fill * 0.75; }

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
      <hemisphereLight ref={bounce} args={["#ffffff", "#5a4636", 0.5]} />
      <directionalLight ref={sun} position={[-3, 6, 4]} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-6} />
    </>
  );
}

export default function StoryCanvas({ ids, projectCount, lowPower, onContextLost, closeUp }: { closeUp: boolean; ids: ChapterId[]; projectCount: number; lowPower: boolean; onContextLost: () => void }) {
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
      <Director ids={ids} frameRef={frameRef} shadows={!lowPower} closeUp={closeUp} />
      {/* The models load here; the lights and camera above are already running. */}
      <Suspense fallback={null}>
        <group name="apartment">
          <Apartment frameRef={frameRef} projectCount={Math.min(6, projectCount)} />
        </group>
        <group name="gym" visible={false}>
          <Gym frameRef={frameRef} />
        </group>
        <group name="metro" visible={false}>
          <Metro />
        </group>
        <group name="bus" visible={false}>
          <Bus />
        </group>
        <Character frameRef={frameRef} />
      </Suspense>
    </Canvas>
  );
}
