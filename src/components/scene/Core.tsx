"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { AdditiveBlending, MathUtils, type Group, type ShaderMaterial } from "three";
import type { World } from "./world";

/** The reactor core: a sphere boiling with 3D noise, lit only by its own iridescent rim. */
const vertexShader = /* glsl */ `
  uniform float uTime, uEnergy;
  varying vec3 vView;
  varying float vNoise;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }

  void main() {
    float n = noise(position * 1.6 + vec3(0.0, uTime * 0.55, uTime * 0.3)) + 0.45 * noise(position * 3.4 - uTime * 0.8);
    vNoise = n / 1.45;
    vec3 p = position * (1.0 + (vNoise - 0.5) * uEnergy * 1.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime, uHeat;
  varying vec3 vView;
  varying float vNoise;

  void main() {
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    float rim = pow(1.0 - abs(dot(normal, normalize(-vView))), 2.0);
    vec3 cyan = vec3(0.01, 0.85, 1.0), magenta = vec3(1.0, 0.02, 0.65), violet = vec3(0.09, 0.01, 0.35);
    vec3 glow = mix(cyan, magenta, clamp(smoothstep(0.35, 0.7, vNoise) + uHeat - 0.35, 0.0, 1.0));
    vec3 color = violet * (0.25 + vNoise * 0.7) + glow * rim * 1.5;
    // Bands of light sweeping upwards.
    color += glow * pow(0.5 + 0.5 * sin(vView.y * 14.0 - uTime * 3.0), 12.0) * 0.28;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const RINGS = [
  { radius: 2.15, color: "#1ef0ff", speed: [0.5, 0.2], tilt: [1.25, 0.3] },
  { radius: 2.5, color: "#ff2bd6", speed: [-0.3, 0.45], tilt: [0.5, 1.1] },
  { radius: 2.9, color: "#7b3bff", speed: [0.2, -0.3], tilt: [1.8, -0.6] },
] as const;

export function Core({ worldRef, detail }: { worldRef: RefObject<World>; detail: number }) {
  const root = useRef<Group>(null);
  const shell = useRef<Group>(null);
  const rings = useRef<Group>(null);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uEnergy: { value: 0.3 }, uHeat: { value: 0 } }), []);

  useFrame((state, rawDelta) => {
    const g = root.current, m = material.current;
    if (!g || !m || !shell.current || !rings.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const { station, spin, pointer, velocity } = worldRef.current;
    const view = state.viewport.getCurrentViewport(state.camera, [0, 0, 0]);
    const narrow = state.size.width < 720;
    const u = m.uniforms as typeof uniforms;

    u.uTime.value = state.clock.elapsedTime;
    u.uEnergy.value = MathUtils.damp(u.uEnergy.value, station.energy + Math.min(0.5, Math.abs(velocity)), 4, delta);
    u.uHeat.value = MathUtils.damp(u.uHeat.value, station.heat, 2, delta);

    // Behind the text on phones: smaller and higher up.
    const size = station.core * Math.min(1, view.width / 13) * (narrow ? 1.5 : 1);
    g.scale.setScalar(MathUtils.damp(g.scale.x, size, 3, delta));
    g.visible = g.scale.x > 0.02;
    g.position.x = MathUtils.damp(g.position.x, narrow ? 0 : station.side * view.width, 2.4, delta);
    g.position.y = MathUtils.damp(g.position.y, narrow ? view.height * 0.22 : 0, 2.4, delta);
    g.rotation.y = state.clock.elapsedTime * 0.2 + spin.y + (pointer.x > 2 ? 0 : pointer.x * 0.4);
    g.rotation.x = spin.x - (pointer.y > 2 ? 0 : pointer.y * 0.25);

    shell.current.rotation.y -= delta * 0.35;
    shell.current.rotation.z += delta * 0.15;
    rings.current.children.forEach((ring, i) => {
      ring.rotation.x += delta * RINGS[i]!.speed[0];
      ring.rotation.y += delta * RINGS[i]!.speed[1];
    });
  });

  return (
    <group ref={root}>
      <mesh>
        <icosahedronGeometry args={[1.45, detail]} />
        <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
      </mesh>
      <group ref={shell}>
        <mesh>
          <icosahedronGeometry args={[1.85, 1]} />
          <meshBasicMaterial color="#6f5cff" wireframe transparent opacity={0.22} depthWrite={false} blending={AdditiveBlending} />
        </mesh>
      </group>
      <group ref={rings}>
        {RINGS.map((r) => (
          <group key={r.radius} rotation={[r.tilt[0], r.tilt[1], 0]}>
            <mesh>
              <torusGeometry args={[r.radius, 0.012, 6, 128]} />
              <meshBasicMaterial color={r.color} transparent opacity={0.8} depthWrite={false} />
            </mesh>
            <mesh position={[r.radius, 0, 0]}>
              <octahedronGeometry args={[0.09]} />
              <meshBasicMaterial color={r.color} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
