"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { useUniverseStore } from "@/lib/universe/store";

/**
 * Camera motion by damped interpolation (no animation library): every frame the
 * camera position and look-at target move a fraction of the way to their goals,
 * so transitions ease in and out and can be interrupted at any moment.
 */
const LAMBDA = 2.6; // higher = snappier
const INSTANT = 1000; // reduced motion: effectively no easing

export function CameraRig({ distance, fov }: { distance: number; fov: number }) {
  const look = useMemo(() => new Vector3(0, 0, 0), []);
  const goal = useMemo(() => new Vector3(0, 0, distance), [distance]);
  const goalLook = useMemo(() => new Vector3(), []);
  const canvas = useThree((s) => s.gl.domElement);
  // How far the visitor has dragged the overview around (radians).
  const orbit = useRef({ yaw: 0, pitch: 0, from: null as null | { x: number; y: number } });

  useEffect(() => {
    const o = orbit.current;
    const down = (e: PointerEvent) => { if (e.button === 0) o.from = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => {
      if (!o.from) return;
      o.yaw = MathUtils.clamp(o.yaw - (e.clientX - o.from.x) * 0.005, -1, 1);
      o.pitch = MathUtils.clamp(o.pitch + (e.clientY - o.from.y) * 0.004, -0.6, 0.6);
      o.from = { x: e.clientX, y: e.clientY };
    };
    const up = () => { o.from = null; };
    const reset = () => { o.yaw = 0; o.pitch = 0; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("dblclick", reset);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("dblclick", reset);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [canvas]);

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const { active, nodes, reducedMotion } = useUniverseStore.getState();
    const t = state.clock.elapsedTime;
    const { width, height } = state.size;
    const aspect = width / Math.max(1, height);
    const narrow = width < 720;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const node = nodes.find((n) => n.id === active);
    if (node) {
      orbit.current.yaw = 0;
      orbit.current.pitch = 0;
      const [x, y, z] = node.position;
      // Keep the node visible beside the content panel: left of centre on wide screens, above centre on narrow ones.
      goalLook.set(x + (narrow ? 0 : 2.2), y + (narrow ? -1.8 : 0), z);
      goal.set(x + 0.8 + (narrow ? 0 : 2.2), y + 0.6 + (narrow ? -1.8 : 0), z + (narrow ? 8 : 5.5));
    } else {
      // Overview: back off until EVERY node fits on screen (any aspect ratio, any layout from Settings),
      // keeping the configured distance as a minimum; add a slow drift and a little pointer parallax.
      let minX = 0, maxX = 0, minY = 0, maxY = 0;
      for (const n of nodes) {
        minX = Math.min(minX, n.position[0]); maxX = Math.max(maxX, n.position[0]);
        minY = Math.min(minY, n.position[1]); maxY = Math.max(maxY, n.position[1]);
      }
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      const tanHalf = Math.tan(MathUtils.degToRad(fov / 2));
      const needed = Math.max((Math.max(maxY - cy, cy - minY) + 1.8) / tanHalf, (Math.max(maxX - cx, cx - minX) + 1.8) / (tanHalf * aspect)) * 1.12;
      const back = Math.max(distance, needed);
      const drift = reducedMotion ? 0 : 1;
      goalLook.set(cx, cy - 0.5, 0);
      const { yaw, pitch } = orbit.current;
      goal.set(
        cx + back * Math.sin(yaw) * Math.cos(pitch) + drift * (Math.sin(t * 0.1) * 1.2 + state.pointer.x * 0.8),
        cy - 0.5 + back * Math.sin(pitch) + drift * (Math.sin(t * 0.07) * 0.6 + state.pointer.y * 0.5),
        back * Math.cos(yaw) * Math.cos(pitch),
      );
    }

    const lambda = reducedMotion ? INSTANT : LAMBDA;
    camera.position.set(
      MathUtils.damp(camera.position.x, goal.x, lambda, delta),
      MathUtils.damp(camera.position.y, goal.y, lambda, delta),
      MathUtils.damp(camera.position.z, goal.z, lambda, delta),
    );
    look.set(
      MathUtils.damp(look.x, goalLook.x, lambda, delta),
      MathUtils.damp(look.y, goalLook.y, lambda, delta),
      MathUtils.damp(look.z, goalLook.z, lambda, delta),
    );
    camera.lookAt(look);
  });
  return null;
}
