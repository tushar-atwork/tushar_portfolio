"use client";

import { useEffect, useRef } from "react";

/** Evenly spread points on a unit sphere (Fibonacci). */
function spread(i: number, count: number): [number, number, number] {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

/**
 * Skill names orbiting on a draggable sphere. Decorative: the same skills are
 * listed as text right below, so it is hidden from assistive technology.
 */
export function SkillOrbit({ names }: { names: string[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const tags = [...el.children] as HTMLElement[];
    const points = tags.map((_, i) => spread(i, tags.length));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let yaw = 0, pitch = -0.25, speed = 0.004, frame = 0;
    let from: { x: number; y: number } | null = null;

    const draw = () => {
      const rx = Math.min(el.clientWidth * 0.38, 420), ry = el.clientHeight * 0.4;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      points.forEach(([x, y, z], i) => {
        const x1 = x * cy + z * sy, z1 = z * cy - x * sy;
        const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
        const depth = (z2 + 1) / 2; // 0 at the back, 1 at the front
        const tag = tags[i]!;
        tag.style.transform = `translate(-50%, -50%) translate(${(x1 * rx).toFixed(1)}px, ${(y2 * ry).toFixed(1)}px) scale(${(0.6 + depth * 0.6).toFixed(2)})`;
        tag.style.opacity = (0.25 + depth * 0.75).toFixed(2);
        tag.style.zIndex = String(Math.round(depth * 100));
      });
    };
    const tick = () => {
      if (!from) {
        yaw += speed;
        speed += (0.004 - speed) * 0.02; // a flick slowly settles back to the idle spin
      }
      draw();
      frame = requestAnimationFrame(tick);
    };
    const down = (e: PointerEvent) => { from = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => {
      if (!from) return;
      speed = Math.max(-0.08, Math.min(0.08, (e.clientX - from.x) * 0.006));
      yaw += speed;
      pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - from.y) * 0.004));
      from = { x: e.clientX, y: e.clientY };
      if (still) draw();
    };
    const up = () => { from = null; };

    draw();
    // Animate only while on screen.
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting && !still) frame = requestAnimationFrame(tick);
    });
    observer.observe(el);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("resize", draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("resize", draw);
    };
  }, [names]);

  return (
    <div ref={box} className="orbit" aria-hidden="true">
      {names.map((n) => (<span key={n}>{n}</span>))}
    </div>
  );
}
