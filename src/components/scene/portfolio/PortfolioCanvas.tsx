"use client";

/**
 * The Story-Mode-off world: a liquid light field seen from above, with one
 * floating slab for each published item. The camera travels along them. It draws
 * only while something is moving.
 */
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CanvasTexture, DoubleSide, MathUtils, Plane, Raycaster, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4,
  type Group, type PerspectiveCamera, type Texture,
} from "three";
import type { ShowcaseItem } from "@/components/portfolio/types";

const PANEL = { w: 3.4, h: 2.125 };
const FLOOR = -0.6;
const RIPPLES = 8;

/* ---------- shaders: plain colour output, no lights needed ---------- */

const FIELD_VERTEX = /* glsl */ `
uniform vec4 uRipples[${RIPPLES}]; // x, z, start time, strength
uniform float uTime;
varying vec3 vWorld;
varying float vLift;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float lift = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    float age = uTime - uRipples[i].z;
    float d = distance(world.xz, uRipples[i].xy);
    lift += sin((d - age * 3.2) * 4.0) * exp(-abs(d - age * 3.2) * 1.6) * exp(-age * 1.3) * uRipples[i].w;
  }
  world.y += lift * 0.22 + sin(world.x * 0.55) * cos(world.z * 0.45) * 0.16;
  vWorld = world.xyz;
  vLift = lift;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FIELD_FRAGMENT = /* glsl */ `
uniform vec2 uPointer;
uniform float uTravel;
varying vec3 vWorld;
varying float vLift;
float grid(vec2 p) {
  vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  vec3 bg = vec3(0.027, 0.016, 0.102);
  vec3 cyan = vec3(0.12, 0.94, 1.0), violet = vec3(0.48, 0.23, 1.0), magenta = vec3(1.0, 0.17, 0.84);
  vec2 p = vWorld.xz + vLift * 0.18 + vec2(uTravel, 0.0);
  float near = exp(-distance(vWorld.xz, uPointer) * 0.55);
  vec3 tint = mix(violet, cyan, smoothstep(-7.0, 7.0, vWorld.x));
  tint = mix(tint, magenta, smoothstep(0.0, -14.0, vWorld.z) * 0.6);
  vec3 colour = bg + tint * grid(p * 1.1) * (0.2 + near * 0.55 + abs(vLift) * 0.5);
  colour += tint * (near * 0.11 + max(vLift, 0.0) * 0.16);
  colour += violet * exp(-distance(vWorld.xz, vec2(2.2, 0.0)) * 0.6) * 0.2;
  float fade = smoothstep(17.0, 5.0, length(vWorld.xz - vec2(0.0, 1.0)));
  gl_FragColor = vec4(mix(bg, colour, fade), fade);
}`;

const PANEL_VERTEX = /* glsl */ `
uniform float uHover;
uniform vec2 uMouse;
uniform float uTime;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float d = distance(uv, uMouse);
  p.z += sin(d * 18.0 - uTime * 5.0) * 0.025 * uHover * smoothstep(0.55, 0.0, d);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const PANEL_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uHover;
uniform vec2 uMouse;
uniform float uTime;
uniform float uReflect; // 1 for the reflection under the slab
uniform float uFade; // slabs further along the path are dimmer
varying vec2 vUv;
float box(vec2 p, vec2 extent, float r) {
  vec2 q = abs(p) - extent + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 size = vec2(${PANEL.w.toFixed(3)}, ${PANEL.h.toFixed(3)});
  float edge = box((vUv - 0.5) * size, size * 0.5, 0.14);
  if (edge > 0.0) discard;
  vec2 away = vUv - uMouse;
  float d = length(away * vec2(1.6, 1.0));
  float wave = sin(d * 30.0 - uTime * 6.0) * smoothstep(0.42, 0.0, d) * uHover;
  vec2 uv = vUv + normalize(away + 1e-4) * wave * 0.011;
  float split = wave * 0.006;
  vec3 colour = vec3(
    texture2D(uMap, uv + vec2(split, 0.0)).r,
    texture2D(uMap, uv).g,
    texture2D(uMap, uv - vec2(split, 0.0)).b);
  colour += vec3(0.25, 0.55, 1.0) * smoothstep(0.35, 0.0, d) * 0.09 * uHover;
  float rim = smoothstep(-0.05, -0.008, edge);
  colour = mix(colour, mix(vec3(0.12, 0.94, 1.0), vec3(1.0, 0.17, 0.84), vUv.x), rim * (0.55 + uHover * 0.45));
  float alpha = (uReflect > 0.5 ? smoothstep(0.65, 0.0, vUv.y) * 0.22 : 1.0) * uFade;
  gl_FragColor = vec4(colour, alpha);
}`;

/* ---------- textures ---------- */

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, line: number, max: number) {
  let row = "", n = 0;
  for (const word of text.split(/\s+/)) {
    const next = row ? `${row} ${word}` : word;
    if (row && c.measureText(next).width > width) {
      c.fillText(n === max - 1 ? `${row}…` : row, x, y + n * line);
      if (++n === max) return n;
      row = word;
    } else row = next;
  }
  if (row) c.fillText(row, x, y + n * line);
  return n + 1;
}

/** Without a screenshot, a slab is a poster made of the item's own words. */
function poster(item: ShowcaseItem, font: string): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 800;
  const c = canvas.getContext("2d")!;
  const bg = c.createLinearGradient(0, 0, 1280, 800);
  bg.addColorStop(0, "#1b0f52");
  bg.addColorStop(0.55, "#120a34");
  bg.addColorStop(1, "#3a0f4f");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1280, 800);
  for (const [x, y, r, colour] of [[1100, 120, 420, "rgba(30,240,255,.28)"], [120, 760, 460, "rgba(255,43,214,.22)"]] as const) {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, 1280, 800);
  }
  c.textBaseline = "top";
  c.fillStyle = "#1ef0ff";
  c.font = `600 30px ${font}`;
  c.fillText(item.kicker.toUpperCase(), 90, 96);
  c.fillStyle = "#f2eeff";
  c.font = `800 80px ${font}`;
  const rows = wrap(c, item.title, 90, 160, 1100, 94, 3);
  c.fillStyle = "#b9aee8";
  c.font = `400 36px ${font}`;
  wrap(c, item.text, 90, 190 + rows * 94, 1060, 52, rows > 2 ? 2 : 3);
  c.fillStyle = "#f2eeff";
  c.font = `600 30px ${font}`;
  wrap(c, item.tags.slice(0, 5).join("   ·   "), 90, 690, 1100, 44, 1);
  return new CanvasTexture(canvas);
}

function chip(label: string, font: string) {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  c.font = `600 40px ${font}`;
  canvas.width = Math.ceil(c.measureText(label).width) + 72;
  canvas.height = 84;
  c.beginPath();
  c.roundRect(2, 2, canvas.width - 4, 80, 40);
  c.fillStyle = "rgba(17,10,48,.86)";
  c.fill();
  c.strokeStyle = "rgba(123,59,255,.9)";
  c.lineWidth = 3;
  c.stroke();
  c.font = `600 40px ${font}`;
  c.fillStyle = "#f2eeff";
  c.textBaseline = "middle";
  c.fillText(label, 36, 44);
  return { map: new CanvasTexture(canvas), ratio: canvas.width / canvas.height };
}

/* ---------- the scene ---------- */

const setCursor = (element: HTMLElement, cursor: string) => { element.style.cursor = cursor; };

const CHIP_SPOTS: Array<[number, number, number]> = [[-1.6, 1.3, 0.5], [1.5, 1.4, -0.4], [1.95, 0.1, 0.7], [-1.95, -0.2, 0.9], [0, 1.6, -0.8]];

type Props = {
  items: ShowcaseItem[];
  index: number;
  browsing: boolean;
  /** The hero element: pointer events come from it, so the words over the canvas don't block the scene. */
  events: HTMLElement;
  lowPower: boolean;
  onPick: (index: number) => void;
  onContextLost: () => void;
};

/** Values every slab reads each frame, written by the world. */
type Stage = {
  pos: number; focus: number; px: number; py: number;
  /** Where the slab being looked at sits, and how big it is. */
  x: number; y: number; scale: number; tall: boolean;
  hovered: number; busy: boolean;
};

/** The slabs report back to the world through these. */
const aim = (stage: { current: Stage }, at: number) => { stage.current.hovered = at; };
const unaim = (stage: { current: Stage }, at: number) => { if (stage.current.hovered === at) stage.current.hovered = -1; };
const keepDrawing = (stage: { current: Stage }) => { stage.current.busy = true; };

const fromText = (e: ThreeEvent<PointerEvent | MouseEvent>) => !!(e.nativeEvent.target as Element).closest("a, button, nav, .pf-browse");

function Slab({ item, at, stage, time, events, onPick }: { item: ShowcaseItem; at: number; stage: { current: Stage }; time: { value: number }; events: HTMLElement; onPick: (i: number) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const slab = useRef<Group>(null);
  const reflection = useRef<Group>(null);
  const hover = useRef({ value: 0, mouse: new Vector2(0.5, 0.5) });
  const [ready, setReady] = useState(false);
  const uniforms = useMemo(() => {
    const shared = { uMap: { value: null as Texture | null }, uHover: { value: 0 }, uMouse: { value: new Vector2(0.5, 0.5) }, uFade: { value: 1 }, uTime: time };
    return { front: { ...shared, uReflect: { value: 0 } }, mirror: { ...shared, uReflect: { value: 1 } } };
  }, [time]);
  const materials = useMemo(() => ({
    front: new ShaderMaterial({ vertexShader: PANEL_VERTEX, fragmentShader: PANEL_FRAGMENT, uniforms: uniforms.front, transparent: true }),
    mirror: new ShaderMaterial({ vertexShader: PANEL_VERTEX, fragmentShader: PANEL_FRAGMENT, uniforms: uniforms.mirror, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide }),
  }), [uniforms]);
  useEffect(() => () => { materials.front.dispose(); materials.mirror.dispose(); }, [materials]);
  const live = useRef(uniforms.front);

  // The slab's picture: the item's screenshot, else a poster in the site's own fonts.
  useEffect(() => {
    let cancelled = false;
    let made: Texture | null = null;
    const apply = (texture: Texture) => {
      if (cancelled) return texture.dispose();
      made = texture;
      live.current.uMap.value = texture;
      setReady(true);
      invalidate();
    };
    const font = getComputedStyle(events.querySelector(".pf-name") ?? events).fontFamily;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      const drawn = () => apply(poster(item, font));
      if (item.image) new TextureLoader().setCrossOrigin("anonymous").load(item.image, apply, undefined, drawn);
      else drawn();
    });
    return () => { cancelled = true; made?.dispose(); };
  }, [item, events, invalidate]);

  useFrame((_, raw) => {
    const s = stage.current;
    const h = hover.current;
    const d = at - s.pos;
    const away = Math.abs(d);
    const f = s.focus;
    const to = s.hovered === at ? 1 : 0;
    h.value = MathUtils.damp(h.value, to, 7, Math.min(raw, 0.05));
    live.current.uHover.value = h.value;
    live.current.uMouse.value.lerp(h.mouse, 0.2);
    live.current.uFade.value = MathUtils.clamp(1.15 - away * MathUtils.lerp(0.4, 0.35, f), 0, 1);
    // Overview: the next items recede behind the first. Travelling: they sit to either side.
    const x = s.x + d * MathUtils.lerp(s.tall ? 0.7 : 1.15, PANEL.w * s.scale * 1.04, f);
    const z = -Math.min(away, 3) * MathUtils.lerp(2.6, 1.7, f) + h.value * 0.25;
    const turn = MathUtils.lerp(s.tall ? 0 : -0.3, -MathUtils.clamp(d, -1, 1) * 0.55, f) + s.px * 0.08 * (1 - f * 0.6);
    for (const [group, mirrored] of [[slab.current, false], [reflection.current, true]] as const) {
      if (!group) continue;
      group.position.set(x, mirrored ? 2 * (FLOOR + 0.12) - s.y : s.y, z);
      group.scale.set(s.scale, mirrored ? -s.scale : s.scale, s.scale);
      group.rotation.set((mirrored ? -1 : 1) * s.py * 0.03, turn, 0);
      group.visible = ready && away < 3;
    }
    if (Math.abs(h.value - to) > 0.003 || h.value > 0.003) keepDrawing(stage);
  });

  const point = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.uv) hover.current.mouse.copy(e.uv);
    const on = !fromText(e);
    if (on) aim(stage, at);
    else unaim(stage, at);
    setCursor(events, on ? "pointer" : "");
    invalidate();
  };

  return (
    <>
      <group ref={reflection} visible={false}>
        <mesh renderOrder={1}>
          <planeGeometry args={[PANEL.w, PANEL.h]} />
          <primitive object={materials.mirror} attach="material" />
        </mesh>
      </group>
      <group ref={slab} visible={false}>
        <mesh
          renderOrder={3}
          onPointerMove={point}
          onPointerOut={() => { unaim(stage, at); setCursor(events, ""); invalidate(); }}
          onClick={(e) => { e.stopPropagation(); if (!fromText(e)) onPick(at); }}
        >
          <planeGeometry args={[PANEL.w, PANEL.h, 40, 26]} />
          <primitive object={materials.front} attach="material" />
        </mesh>
      </group>
    </>
  );
}

function World({ items, index, browsing, events, lowPower, onPick }: Omit<Props, "onContextLost">) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const chips = useRef<Group>(null);
  const view = useRef({ pos: index, focus: 0 });
  const stage = useRef<Stage>({ pos: index, focus: 0, px: 0, py: 0, x: 0, y: 1.5, scale: 1, tall: false, hovered: -1, busy: false });
  const motion = useRef({ x: 0, y: 0, until: 0, ripple: 0, last: new Vector2(99, 99) });
  const tools = useRef({ ray: new Raycaster(), floor: new Plane(new Vector3(0, 1, 0), -FLOOR), hit: new Vector3(), ndc: new Vector2(), eye: new Vector3(), look: new Vector3() });
  const started = useRef(0);
  const [passing, setPassing] = useState(index);
  const [labels, setLabels] = useState<Array<ReturnType<typeof chip>>>([]);

  const field = useMemo(() => ({
    uRipples: { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0)) },
    uPointer: { value: new Vector2(2.2, 1) },
    uTime: { value: 0 },
    uTravel: { value: 0 },
  }), []);
  const floor = useMemo(() => new ShaderMaterial({ vertexShader: FIELD_VERTEX, fragmentShader: FIELD_FRAGMENT, uniforms: field, transparent: true, depthWrite: false }), [field]);
  useEffect(() => () => floor.dispose(), [floor]);
  const liquid = useRef(field);

  // Floating technology tags around the first item, on the overview.
  useEffect(() => {
    if (lowPower) return;
    let cancelled = false;
    let made: Array<ReturnType<typeof chip>> = [];
    const font = getComputedStyle(events.querySelector(".pf-name") ?? events).fontFamily;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      made = (items[0]?.tags ?? []).slice(0, CHIP_SPOTS.length).map((t) => chip(t, font));
      setLabels(made);
    });
    return () => { cancelled = true; for (const l of made) l.map.dispose(); };
  }, [items, events, lowPower]);
  useEffect(() => { invalidate(); }, [labels, size, invalidate]);

  // The camera glides between the overview and the path, and along the path.
  useEffect(() => {
    const tween = gsap.to(view.current, { pos: index, focus: browsing ? 1 : 0, duration: still ? 0 : 1.25, ease: "power3.inOut", onUpdate: () => invalidate() });
    setCursor(events, "");
    invalidate();
    return () => { tween.kill(); };
  }, [index, browsing, still, events, invalidate]);

  // Pointer: parallax, the field's glow and its ripples.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const m = motion.current;
      const t = tools.current;
      const box = gl.domElement.getBoundingClientRect();
      t.ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      m.x = t.ndc.x;
      m.y = t.ndc.y;
      if (still) return;
      t.ray.setFromCamera(t.ndc, camera);
      if (t.ray.ray.intersectPlane(t.floor, t.hit)) {
        const u = liquid.current;
        u.uPointer.value.set(t.hit.x, t.hit.z);
        if (m.last.distanceTo(u.uPointer.value) > 0.9) {
          m.last.copy(u.uPointer.value);
          u.uRipples.value[m.ripple++ % RIPPLES]!.set(t.hit.x, t.hit.z, u.uTime.value, 0.7);
          m.until = performance.now() + 2600;
        }
      }
      invalidate();
    };
    events.addEventListener("pointermove", onMove, { passive: true });
    return () => { events.removeEventListener("pointermove", onMove); setCursor(events, ""); };
  }, [events, camera, gl, still, invalidate]);

  // Runs before the slabs' frame callbacks (it is registered first), so they read this frame's values.
  useFrame(({ camera: cam }, raw) => {
    const m = motion.current;
    const t = tools.current;
    const s = stage.current;
    const dt = Math.min(raw, 0.05);
    started.current ||= performance.now();
    liquid.current.uTime.value = (performance.now() - started.current) / 1000;
    s.px = MathUtils.damp(s.px, still ? 0 : m.x, 3.5, dt);
    s.py = MathUtils.damp(s.py, still ? 0 : m.y, 3.5, dt);
    s.pos = view.current.pos;
    s.focus = view.current.focus;
    if (Math.round(s.pos) !== passing) setPassing(Math.round(s.pos));

    const f = s.focus;
    const portrait = size.width < size.height;
    const half = Math.tan(MathUtils.degToRad((cam as PerspectiveCamera).fov) / 2);
    const aspect = size.width / size.height;

    // Overview: the first slab to the right of the words, or under them on a tall screen.
    const reach = 8.6 * half * aspect;
    const homeX = portrait ? 0 : Math.min(2.35, reach * 0.47);
    const homeScale = portrait ? Math.min(1, (aspect * 11.5 * half * 1.7) / PANEL.w) : Math.min(1, (reach * 0.82) / PANEL.w);
    const homeLook = portrait ? 2.3 : 1.05;
    let homeY = 1.5;
    if (portrait) {
      const words = events.querySelector<HTMLElement>(".pf-intro");
      const unit = (2 * 11.5 * half) / size.height; // world units per pixel at the slab
      const middle = (words ? words.offsetTop + words.offsetHeight : size.height * 0.55) + 20 + (PANEL.h * homeScale) / unit / 2;
      homeY = homeLook - (middle - size.height / 2) * unit;
    }
    // Travelling: square on to the slab, with room for its neighbours on a wide screen.
    const distance = Math.max(portrait ? 4 : 6.2, PANEL.w / (2 * half * aspect * (portrait ? 0.84 : 0.46)));

    s.tall = portrait;
    s.x = MathUtils.lerp(homeX, 0, f);
    s.y = MathUtils.lerp(homeY, 1.5, f);
    s.scale = MathUtils.lerp(homeScale, 1, f);
    t.eye.set(0, portrait ? 3.6 : 3.1, portrait ? 11.5 : 8.6).lerp(t.hit.set(0, 2.1, distance), f);
    t.look.set(0, homeLook, 0).lerp(t.hit.set(0, portrait ? 1.3 : 1.2, 0), f);

    const sway = 1 - f * 0.6;
    cam.position.set(t.eye.x + s.px * 0.6 * sway, t.eye.y + s.py * 0.3 * sway, t.eye.z);
    cam.lookAt(t.look);
    liquid.current.uTravel.value = s.pos * 3.6;

    if (chips.current) {
      const shown = Math.max(0, 1 - f * 2 - s.pos);
      chips.current.position.set(s.x + s.px * 0.18, s.y + s.py * 0.12, 0);
      chips.current.scale.setScalar(s.scale);
      chips.current.visible = shown > 0;
      for (const sprite of chips.current.children) (sprite as unknown as { material: { opacity: number } }).material.opacity = shown;
    }

    const settling = Math.abs(s.px - (still ? 0 : m.x)) > 0.002 || Math.abs(s.py - (still ? 0 : m.y)) > 0.002;
    // The liquid keeps moving while the pointer rests on a slab; otherwise the picture holds still.
    if (settling || s.busy || performance.now() < m.until) invalidate();
    s.busy = false;
  });

  // Only the slabs near the visitor exist, so memory does not grow with the number of items.
  const spread = lowPower ? 1 : 2;

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={FLOOR} renderOrder={0}>
        <planeGeometry args={[44, 36, lowPower ? 60 : 150, lowPower ? 50 : 120]} />
        <primitive object={floor} attach="material" />
      </mesh>
      {items.map((item, i) => (Math.abs(i - passing) <= spread || Math.abs(i - index) <= spread) && (
        <Slab key={item.key} item={item} at={i} stage={stage} time={field.uTime} events={events} onPick={onPick} />
      ))}
      <group ref={chips}>
        {labels.map((l, i) => (
          <sprite key={i} position={CHIP_SPOTS[i]!} scale={[0.28 * l.ratio, 0.28, 1]} renderOrder={4}>
            <spriteMaterial map={l.map} transparent depthWrite={false} />
          </sprite>
        ))}
      </group>
    </>
  );
}

export default function PortfolioCanvas({ onContextLost, ...props }: Props) {
  return (
    <Canvas
      flat
      linear
      frameloop="demand"
      dpr={props.lowPower ? 1 : [1, 1.6]}
      camera={{ fov: 40, position: [0, 3.1, 8.6] }}
      gl={{ antialias: !props.lowPower, powerPreference: "high-performance" }}
      eventSource={props.events}
      eventPrefix="client"
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onContextLost(); }, { once: true });
      }}
    >
      <World {...props} />
    </Canvas>
  );
}
