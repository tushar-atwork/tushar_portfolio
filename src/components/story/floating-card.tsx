"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { hangBadge } from "./badge-swing";

/** Floats the ID card beside its section. Decorative: everything on it is also in the page. */
export function FloatingCard({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const badge = box.current?.querySelector<HTMLElement>(".badge");
    if (!badge) return;
    const swing = hangBadge(badge);
    let frame = 0;
    const tick = () => { frame = requestAnimationFrame(tick); swing.step(); };
    // It only moves while it can be seen.
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting) tick();
    });
    seen.observe(badge);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); swing.destroy(); };
  }, []);
  return <div ref={box} className="id-float" aria-hidden="true"><div>{children}</div></div>;
}
