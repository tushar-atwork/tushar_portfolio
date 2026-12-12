"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Vector2 } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** Neon glow. A positive useFrame priority hands rendering over from R3F to the composer. */
export function Bloom() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const { composer, passes } = useMemo(() => {
    const composer = new EffectComposer(gl);
    const passes = [new RenderPass(scene, camera), new UnrealBloomPass(new Vector2(256, 256), 0.75, 0.55, 0.12), new OutputPass()];
    for (const pass of passes) composer.addPass(pass);
    return { composer, passes };
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
  }, [composer, size, dpr]);

  useEffect(() => () => {
    for (const pass of passes) pass.dispose();
    composer.dispose();
  }, [composer, passes]);

  useFrame((_, delta) => composer.render(delta), 1);
  return null;
}
