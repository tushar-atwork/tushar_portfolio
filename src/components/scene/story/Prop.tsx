"use client";

import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { Box3, Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Name of a node in public/models/props.glb, without its "prop_" prefix. */
export type PropName =
  | "bed" | "nightstand" | "clock" | "mirror" | "sink" | "towel" | "coffee" | "mug" | "fridge" | "counter" | "table"
  | "chair" | "desk" | "officechair" | "monitor" | "keyboard" | "books" | "phone" | "plant" | "headphones" | "backpack";

type Vec = [number, number, number];
/** Exact width, height and depth, or one of them with the others kept in proportion. */
type Size = Vec | { width: number } | { height: number };

/**
 * A downloaded model, resized to fit the set. `at` is where the middle of its base goes;
 * `turn` is the rotation about the vertical axis.
 */
export function Prop({ name, size, at = [0, 0, 0], turn = 0 }: { name: PropName; size: Size; at?: Vec; turn?: number }) {
  const { scene } = useLoader(GLTFLoader, "/models/props.glb");
  const { model, offset, natural } = useMemo(() => {
    const model = scene.getObjectByName(`prop_${name}`)!.clone(true);
    model.traverse((o) => { if (o instanceof Mesh) { o.castShadow = true; o.receiveShadow = true; } });
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model);
    const centre = box.getCenter(new Vector3());
    return { model, offset: [-centre.x, -box.min.y, -centre.z] as Vec, natural: box.getSize(new Vector3()) };
  }, [scene, name]);
  const scale: Vec | number = Array.isArray(size)
    ? [size[0] / natural.x, size[1] / natural.y, size[2] / natural.z]
    : "width" in size ? size.width / natural.x : size.height / natural.y;

  return (
    <group position={at} rotation={[0, turn, 0]}>
      <group scale={scale}>
        <primitive object={model} position={offset} />
      </group>
    </group>
  );
}
