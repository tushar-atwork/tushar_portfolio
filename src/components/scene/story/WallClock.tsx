"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import { CanvasTexture, SRGBColorSpace, type Group, type MeshBasicMaterial } from "three";
import type { Frame } from "@/lib/story/timeline";

/** An analog wall clock with a small digital readout. It shows the story's time of day. */
const SIZE = 512, RADIUS = 0.25;
const TAU = Math.PI * 2;

const label = (minutes: number) => {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

function drawFace(ctx: CanvasRenderingContext2D, digital: string) {
  const c = SIZE / 2;
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = "#f7f4ee";
  ctx.beginPath(); ctx.arc(c, c, c, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#20202a";
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU, major = i % 5 === 0;
    ctx.lineWidth = major ? 9 : 3;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * (major ? 214 : 228), c - Math.cos(a) * (major ? 214 : 228));
    ctx.lineTo(c + Math.sin(a) * 242, c - Math.cos(a) * 242);
    ctx.stroke();
  }
  ctx.fillStyle = "#14141c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 58px system-ui, sans-serif";
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * TAU;
    ctx.fillText(String(n), c + Math.sin(a) * 172, c - Math.cos(a) * 172);
  }
  ctx.fillStyle = "#20202a";
  ctx.beginPath(); ctx.roundRect(c - 88, c + 58, 176, 62, 16); ctx.fill();
  ctx.fillStyle = "#7ff3ff";
  ctx.font = "700 46px ui-monospace, Consolas, monospace";
  ctx.fillText(digital, c, c + 91);
}

function Hand({ length, width, color, z }: { length: number; width: number; color: string; z: number }) {
  return (
    <mesh position={[0, length / 2 - length * 0.12, z]}>
      <boxGeometry args={[width, length, 0.006]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

export function WallClock({ frameRef, position }: { frameRef: RefObject<Frame>; position: [number, number, number] }) {
  const hour = useRef<Group>(null);
  const minute = useRef<Group>(null);
  /** The time on the dial, tweened towards the story's time. */
  const dial = useRef({ minutes: Number.NaN });
  const wanted = useRef(Number.NaN);
  const shown = useRef("");
  const still = useRef(false);
  /** Loaded after the scene, shared with the chapter timelines; until then the hands simply jump. */
  const tween = useRef<typeof import("gsap").gsap | null>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const face = useRef<{ ctx: CanvasRenderingContext2D; texture: CanvasTexture } | null>(null);

  useEffect(() => {
    still.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    face.current = { ctx: canvas.getContext("2d")!, texture };
    if (material.current) {
      material.current.map = texture;
      material.current.needsUpdate = true;
    }
    shown.current = "";
    const state = dial.current;
    let gone = false;
    void import("gsap").then((m) => { if (!gone) tween.current = m.gsap; });
    return () => { gone = true; tween.current?.killTweensOf(state); texture.dispose(); face.current = null; };
  }, []);

  useFrame(() => {
    const target = frameRef.current.clock;
    if (Number.isNaN(dial.current.minutes)) dial.current.minutes = target;
    if (target !== wanted.current) {
      wanted.current = target;
      if (tween.current && !still.current) tween.current.to(dial.current, { minutes: target, duration: 1.4, ease: "power2.inOut", overwrite: true });
      else dial.current.minutes = target;
    }
    const now = dial.current.minutes;
    if (hour.current) hour.current.rotation.z = -(now / 720) * TAU;
    // The minute hand takes the short way, so a jump of hours does not spin it wildly.
    if (minute.current) {
      const to = -((target % 60) / 60) * TAU, from = minute.current.rotation.z;
      const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      minute.current.rotation.z = Math.abs(now - target) < 0.5 ? to : from + turn * 0.12;
    }
    const digital = label(Math.abs(now - target) < 0.5 ? target : Math.round(now / 5) * 5);
    if (face.current && digital !== shown.current) {
      shown.current = digital;
      drawFace(face.current.ctx, digital);
      face.current.texture.needsUpdate = true;
    }
  });

  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.02]} castShadow>
        <cylinderGeometry args={[RADIUS, RADIUS, 0.04, 40]} />
        <meshStandardMaterial color="#2a2833" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.042]}>
        <circleGeometry args={[RADIUS * 0.9, 40]} />
        <meshBasicMaterial ref={material} />
      </mesh>
      <mesh position={[0, 0, 0.042]}>
        <torusGeometry args={[RADIUS * 0.93, 0.018, 10, 48]} />
        <meshStandardMaterial color="#b9b6c0" roughness={0.3} metalness={0.7} />
      </mesh>
      <group ref={hour} position={[0, 0, 0.05]}><Hand length={0.14} width={0.022} color="#14141c" z={0} /></group>
      <group ref={minute} position={[0, 0, 0.058]}><Hand length={0.21} width={0.013} color="#c2304a" z={0} /></group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.066]}>
        <cylinderGeometry args={[0.018, 0.018, 0.012, 16]} />
        <meshStandardMaterial color="#14141c" />
      </mesh>
    </group>
  );
}
