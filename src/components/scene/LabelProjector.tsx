"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { labelRegistry } from "@/lib/universe/label-registry";
import { useUniverseStore } from "@/lib/universe/store";

/** Moves the floating DOM labels to each node's projected screen position, every frame, without React renders. */
export function LabelProjector() {
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const n of useUniverseStore.getState().nodes) {
      const el = labelRegistry.get(n.id);
      if (!el) continue;
      v.set(n.position[0], n.position[1], n.position[2]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      // Place the label just below the sphere's on-screen radius (which grows as the camera approaches).
      const dist = Math.max(0.5, camera.position.distanceTo(v.set(n.position[0], n.position[1], n.position[2])));
      const radiusPx = (0.5 * 1.2) / (dist * Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2))) * (size.height / 2);
      v.set(n.position[0], n.position[1], n.position[2]).project(camera);
      const visible = v.z < 1 && x > -40 && x < size.width + 40 && y > -40 && y < size.height + 40;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + radiusPx + 10).toFixed(1)}px, 0) translateX(-50%)`;
      el.dataset.nx = x.toFixed(1);
      el.dataset.ny = y.toFixed(1);
      el.style.opacity = visible ? "1" : "0";
      el.style.pointerEvents = visible ? "auto" : "none";
    }
  });
  return null;
}
