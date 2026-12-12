"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, MathUtils, NormalBlending, type Group, type MeshStandardMaterial, type Points } from "three";
import type { UniverseNode } from "@/lib/universe/nodes";
import { useUniverseStore } from "@/lib/universe/store";
import { PALETTE } from "./palette";

/** Soft radial glow (white centre fading to transparent), tinted per node by the sprite colour. */
function useGlowTexture() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new CanvasTexture(c);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function OrbitNode({ node, index }: { node: UniverseNode; index: number }) {
  const group = useRef<Group>(null);
  const rings = useRef<Group>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const theme = useUniverseStore((s) => s.theme);
  const focusNode = useUniverseStore((s) => s.focusNode);
  const setHovered = useUniverseStore((s) => s.setHovered);
  const p = PALETTE[theme];
  const glow = useGlowTexture();

  useFrame((state, delta) => {
    const g = group.current;
    const m = material.current;
    if (!g || !m) return;
    const { active, hovered, reducedMotion, theme: th } = useUniverseStore.getState();
    const isActive = active === node.id;
    const isHover = hovered === node.id;
    g.scale.setScalar(MathUtils.damp(g.scale.x, isActive ? 1.35 : isHover ? 1.2 : 1, 6, delta));
    g.position.y = node.position[1] + (reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.6 + index * 1.3) * 0.18);
    const rest = th === "dark" ? 0.45 : 0.2;
    if (rings.current && !reducedMotion) {
      const speed = isActive || isHover ? 1.8 : 0.35;
      rings.current.rotation.y += delta * speed;
      rings.current.rotation.z += delta * speed * 0.4;
    }
    m.emissiveIntensity = MathUtils.damp(m.emissiveIntensity, isActive ? 0.9 : isHover ? 0.8 : rest, 6, delta);
  });

  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  return (
    <group ref={group} position={node.position}>
      <mesh
        // e.delta is how far the pointer travelled: a drag is not a click.
        onClick={(e) => { e.stopPropagation(); if (e.delta <= 6) focusNode(node.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(node.id); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHovered(null); document.body.style.cursor = ""; }}
      >
        <sphereGeometry args={[0.5, 32, 24]} />
        <meshStandardMaterial ref={material} color={node.color} emissive={node.color} emissiveIntensity={0.7} roughness={0.4} metalness={0.1} />
      </mesh>
      <group ref={rings} rotation={[index * 0.7, index * 1.1, 0]}>
        {[0.82, 1.02].map((radius, i) => (
          <mesh key={radius} rotation={[Math.PI / 2 - i * 0.9, i * 0.5, 0]}>
            <torusGeometry args={[radius, 0.012, 6, 64]} />
            <meshBasicMaterial color={node.color} transparent opacity={0.65 - i * 0.25} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <sprite scale={[3.4, 3.4, 1]}>
        <spriteMaterial map={glow} color={node.color} transparent opacity={p.additive ? 0.55 : 0.45} depthWrite={false} blending={p.additive ? AdditiveBlending : NormalBlending} />
      </sprite>
    </group>
  );
}

/** The central "Tushar" node: a slowly turning wireframe around a glowing core. Clicking it returns to the overview. */
function CentralNode() {
  const shell = useRef<Group>(null);
  const theme = useUniverseStore((s) => s.theme);
  const focusNode = useUniverseStore((s) => s.focusNode);
  const p = PALETTE[theme];

  useFrame((_, delta) => {
    if (shell.current && !useUniverseStore.getState().reducedMotion) {
      shell.current.rotation.y += delta * 0.25;
      shell.current.rotation.x += delta * 0.1;
    }
  });

  return (
    <group onClick={(e) => { e.stopPropagation(); if (e.delta <= 6) focusNode(null); }}>
      <mesh>
        <sphereGeometry args={[0.65, 32, 24]} />
        <meshStandardMaterial color={p.core} emissive={p.core} emissiveIntensity={theme === "dark" ? 1.1 : 0.5} roughness={0.35} />
      </mesh>
      <group ref={shell}>
        <mesh>
          <icosahedronGeometry args={[1.15, 1]} />
          <meshBasicMaterial color={p.core} wireframe transparent opacity={0.55} />
        </mesh>
      </group>
    </group>
  );
}

const PULSES = 3;

/** Points of light travelling from the centre out to every node. */
function Pulses({ nodes }: { nodes: UniverseNode[] }) {
  const ref = useRef<Points>(null);
  const theme = useUniverseStore((s) => s.theme);
  const p = PALETTE[theme];
  const glow = useGlowTexture();
  const start = useMemo(() => new Float32Array(nodes.length * PULSES * 3), [nodes]);

  useFrame(({ clock }) => {
    const points = ref.current;
    if (!points) return;
    const { reducedMotion } = useUniverseStore.getState();
    points.visible = !reducedMotion;
    if (reducedMotion) return;
    const attr = points.geometry.getAttribute("position");
    nodes.forEach((n, i) => {
      for (let k = 0; k < PULSES; k++) {
        const t = (clock.elapsedTime * 0.22 + k / PULSES + i * 0.17) % 1;
        attr.setXYZ(i * PULSES + k, n.position[0] * t, n.position[1] * t, n.position[2] * t);
      }
    });
    attr.needsUpdate = true;
  });

  if (nodes.length === 0) return null;
  return (
    <points ref={ref} key={nodes.length} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[start, 3]} />
      </bufferGeometry>
      <pointsMaterial color={p.core} map={glow} size={0.6} sizeAttenuation transparent depthWrite={false} blending={p.additive ? AdditiveBlending : NormalBlending} />
    </points>
  );
}

/** Faint lines from the centre to every node. */
function Links({ nodes }: { nodes: UniverseNode[] }) {
  const theme = useUniverseStore((s) => s.theme);
  const p = PALETTE[theme];
  const positions = useMemo(() => {
    const arr = new Float32Array(nodes.length * 6);
    nodes.forEach((n, i) => arr.set(n.position, i * 6 + 3));
    return arr;
  }, [nodes]);
  if (nodes.length === 0) return null;
  return (
    <lineSegments key={nodes.length}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={p.line} transparent opacity={p.lineOpacity} />
    </lineSegments>
  );
}

export function Nodes({ nodes }: { nodes: UniverseNode[] }) {
  return (
    <>
      <CentralNode />
      <Links nodes={nodes} />
      <Pulses nodes={nodes} />
      {nodes.map((n, i) => (<OrbitNode key={n.id} node={n} index={i} />))}
    </>
  );
}
