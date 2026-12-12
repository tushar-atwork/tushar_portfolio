"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Color, MathUtils, NormalBlending, Vector2, type BufferAttribute, type Points, type ShaderMaterial } from "three";
import { makeShape, morphProgress, mulberry32, SECTION_SHAPES, SPINNING_SHAPES, type ShapeName } from "@/lib/universe/field-shapes";

/**
 * The interactive particle field behind the home page. The GPU does the per-particle
 * work (morphing, pointer push, click ripple); React never re-renders per frame.
 */
const vertexShader = /* glsl */ `
  attribute vec3 aTarget;
  attribute float aSeed;
  uniform float uMix, uTime, uSize, uBurst, uAspect, uPointerStrength;
  uniform vec2 uPointer, uBurstAt;
  varying float vSeed;
  varying float vGlow;
  void main() {
    float m = clamp(uMix * 1.4 - aSeed * 0.4, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);
    vec3 p = mix(position, aTarget, m);
    p += 0.06 * vec3(sin(uTime * 0.8 + aSeed * 40.0), cos(uTime * 0.7 + aSeed * 23.0), sin(uTime * 0.6 + aSeed * 57.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec4 clip = projectionMatrix * mv;
    vec2 ndc = clip.xy / clip.w;

    // Particles move out of the way of the pointer...
    vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
    float push = smoothstep(0.4, 0.0, length(d)) * uPointerStrength;
    mv.xy += normalize(d + 0.0001) * push * 1.1;

    // ...and a click sends a ring travelling outwards.
    vec2 b = (ndc - uBurstAt) * vec2(uAspect, 1.0);
    float ring = smoothstep(0.2, 0.0, abs(length(b) - uBurst * 1.8)) * max(0.0, 1.0 - uBurst / 1.2);
    mv.xy += normalize(b + 0.0001) * ring * 1.2;

    vSeed = aSeed;
    vGlow = max(push, ring);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.55 + aSeed * 0.9) * (1.0 + vGlow) * (12.0 / -mv.z);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColorA, uColorB;
  uniform float uOpacity;
  varying float vSeed;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(mix(uColorA, uColorB, clamp(vSeed * vSeed + vGlow, 0.0, 1.0)), smoothstep(0.5, 0.05, d) * uOpacity);
    #include <colorspace_fragment>
  }
`;

const COLORS = {
  dark: { a: "#8b8bff", b: "#4ee3ff", opacity: 0.9 },
  light: { a: "#4f46e5", b: "#c026d3", opacity: 0.75 },
};

/**
 * Where the shape sits (`side`: fraction of the screen width right of centre), how
 * big and how strong it is, decided from the scroll position.
 */
type Target = { shape: ShapeName; side: number; size: number; strength: number };

function targetForScroll(): Target {
  const line = window.innerHeight * 0.55;
  let found: Target = { shape: "sphere", side: 0.24, size: 1, strength: 1 };
  for (const [id, shape] of SECTION_SHAPES) {
    const el = document.getElementById(id);
    if (!el) continue;
    // Running text is left aligned, so below the hero the field moves right, shrinks and dims.
    if (el.getBoundingClientRect().top < line) found = { shape, side: 0.32, size: 0.75, strength: 0.55 };
  }
  // The last section can be too short to ever cross the line.
  if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && document.getElementById("contact")) {
    found = { shape: "wave", side: 0.32, size: 0.75, strength: 0.55 };
  }
  return found;
}

/** Points inside the letters, sampled from a 2D canvas, in the range -1..1. */
function sampleGlyph(text: string): Array<[number, number]> {
  const size = 160;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return [];
  g.font = `800 ${text.length > 1 ? 96 : 130}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, size / 2, size / 2);
  const data = g.getImageData(0, 0, size, size).data;
  const points: Array<[number, number]> = [];
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      if (data[(y * size + x) * 4 + 3]! > 128) points.push([x / (size / 2) - 1, 1 - y / (size / 2)]);
    }
  }
  return points;
}

function Field({ count, monogram, theme }: { count: number; monogram: string; theme: "light" | "dark" }) {
  const points = useRef<Points>(null);
  const material = useRef<ShaderMaterial>(null);
  const gl = useThree((s) => s.gl);

  const glyph = useMemo(() => sampleGlyph(monogram), [monogram]);
  const initial = useMemo(() => {
    const rand = mulberry32(99);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) seeds[i] = rand();
    // Start scattered, so the first thing a visitor sees is the sphere assembling.
    const scattered = new Float32Array(count * 3);
    for (let i = 0; i < scattered.length; i++) scattered[i] = (rand() - 0.5) * 22;
    return { seeds, scattered, sphere: makeShape("sphere", count) };
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uMix: { value: 0 }, uTime: { value: 0 }, uSize: { value: 4 }, uBurst: { value: 10 }, uAspect: { value: 1 },
      uPointer: { value: new Vector2(9, 9) }, uBurstAt: { value: new Vector2() }, uPointerStrength: { value: 0 },
      uColorA: { value: new Color() }, uColorB: { value: new Color() }, uOpacity: { value: 0 },
    }),
    [],
  );

  // Everything that changes continuously lives here and is read inside the frame loop.
  const live = useRef({
    target: { shape: "sphere", side: 0.24, size: 1, strength: 1 } as Target,
    shown: "sphere" as ShapeName,
    pointer: { x: 9, y: 9 },
    burst: null as null | { x: number; y: number },
    drag: null as null | { x: number; y: number },
    spin: { x: 0, y: 0 },
    yaw: 0,
  });

  useEffect(() => {
    const state = live.current;
    const onScroll = () => { state.target = targetForScroll(); };
    const toNdc = (e: PointerEvent) => ({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 });
    const onMove = (e: PointerEvent) => {
      state.pointer = toNdc(e);
      if (state.drag) {
        state.spin.y += (e.clientX - state.drag.x) * 0.008;
        state.spin.x += (e.clientY - state.drag.y) * 0.005;
        state.drag = { x: e.clientX, y: e.clientY };
      }
    };
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest("a, button, input, textarea, select, label, .card, .chat-panel")) return;
      state.burst = toNdc(e);
      // Touch is left alone so that swiping still scrolls the page.
      if (e.pointerType !== "touch" && e.button === 0) state.drag = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => { state.drag = null; };
    const onLeave = () => { state.pointer = { x: 9, y: 9 }; state.drag = null; };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  useFrame((state, rawDelta) => {
    const mesh = points.current;
    const mat = material.current;
    if (!mesh || !mat) return;
    const delta = Math.min(rawDelta, 0.05); // no jumps after the tab was hidden
    const s = live.current;
    const u = mat.uniforms as typeof uniforms;
    const t = state.clock.elapsedTime;

    // A new section: freeze every particle where it is now and send it to the new shape.
    if (s.target.shape !== s.shown) {
      const from = mesh.geometry.getAttribute("position") as BufferAttribute;
      const to = mesh.geometry.getAttribute("aTarget") as BufferAttribute;
      const a = from.array as Float32Array, b = to.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const m = morphProgress(u.uMix.value, initial.seeds[i]!);
        for (let k = i * 3; k < i * 3 + 3; k++) a[k] = a[k]! + (b[k]! - a[k]!) * m;
      }
      b.set(makeShape(s.target.shape, count, glyph));
      from.needsUpdate = true;
      to.needsUpdate = true;
      u.uMix.value = 0;
      s.shown = s.target.shape;
    }

    u.uMix.value = Math.min(1, u.uMix.value + delta / 1.8);
    u.uTime.value = t;
    u.uAspect.value = state.size.width / Math.max(1, state.size.height);
    u.uSize.value = 3.4 * gl.getPixelRatio();
    u.uPointer.value.set(s.pointer.x, s.pointer.y);
    u.uPointerStrength.value = MathUtils.damp(u.uPointerStrength.value, s.pointer.x > 2 ? 0 : 1, 5, delta);
    if (s.burst) {
      u.uBurstAt.value.set(s.burst.x, s.burst.y);
      u.uBurst.value = 0;
      s.burst = null;
    }
    u.uBurst.value += delta;

    const colors = COLORS[theme];
    u.uColorA.value.set(colors.a);
    u.uColorB.value.set(colors.b);
    const narrow = state.size.width < 720;
    u.uOpacity.value = MathUtils.damp(u.uOpacity.value, colors.opacity * s.target.strength * (narrow ? 0.6 : 1), 3, delta);

    // Spin: round shapes turn continuously, readable ones only sway.
    if (SPINNING_SHAPES.has(s.shown)) s.yaw += delta * 0.18;
    else s.yaw = MathUtils.damp(s.yaw, Math.round(s.yaw / (Math.PI * 2)) * Math.PI * 2 + Math.sin(t * 0.35) * 0.3, 2.5, delta);
    if (!s.drag) {
      s.spin.x = MathUtils.damp(s.spin.x, 0, 1.2, delta);
      s.spin.y = MathUtils.damp(s.spin.y, 0, 0.6, delta);
    }
    const parallax = s.pointer.x > 2 ? { x: 0, y: 0 } : s.pointer;
    mesh.rotation.y = s.yaw + s.spin.y + parallax.x * 0.25;
    mesh.rotation.x = MathUtils.clamp(s.spin.x, -1, 1) - parallax.y * 0.18;

    const view = state.viewport.getCurrentViewport(state.camera, [0, 0, 0]);
    mesh.position.x = MathUtils.damp(mesh.position.x, narrow ? 0 : s.target.side * view.width, 2.4, delta);
    mesh.scale.setScalar(MathUtils.damp(mesh.scale.x, Math.min(1, view.width / 8) * s.target.size, 2.4, delta));
  });

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry key={count}>
        <bufferAttribute attach="attributes-position" args={[initial.scattered, 3]} />
        <bufferAttribute attach="attributes-aTarget" args={[initial.sphere, 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[initial.seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
        blending={theme === "dark" ? AdditiveBlending : NormalBlending}
      />
    </points>
  );
}

export default function ParticleField({ monogram, theme, lowPower, onContextLost }: { monogram: string; theme: "light" | "dark"; lowPower: boolean; onContextLost: () => void }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 12], fov: 45, near: 0.1, far: 100 }}
      dpr={lowPower ? 1 : [1, 1.5]}
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
      // The canvas never takes input; the field listens on the window instead, so the page stays clickable.
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => {
        // R3F drops the context on purpose after unmounting; only a canvas still on the page has really failed.
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (gl.domElement.isConnected) onContextLost(); });
      }}
    >
      <Field count={lowPower ? 2600 : 7000} monogram={monogram} theme={theme} />
    </Canvas>
  );
}
