"use client";

/**
 * Scroll flare: rows of cards widen as they come in from the bottom edge, and
 * the page bends with the speed of the scroll. Decorative; off for reduced motion.
 */
import { useEffect } from "react";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Rows in the ordinary, scrolling parts of the page. Pinned story chapters are left alone. */
const targets = () => document.querySelectorAll<HTMLElement>(document.documentElement.dataset.fx === "on"
  ? "#portfolio :is(.finale-grid > *, .timeline > li)"
  : ".chapter:not(#work) :is(.compact-cards > li, .timeline > li, .skill-groups > div)");

/** Position in the page from layout offsets, which the transforms set here do not disturb. */
function place(el: HTMLElement) {
  let top = 0, left = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) {
    top += node.offsetTop;
    left += node.offsetLeft;
  }
  return { top, left };
}

const rest = (el: HTMLElement) => { el.style.removeProperty("transform"); el.style.removeProperty("transition"); };

export function useScrollFlare() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, speed = 0, before = window.scrollY, then = performance.now();
    const moved = new Set<HTMLElement>();

    const draw = (now: number) => {
      frame = 0;
      const dt = clamp((now - then) / 1000, 0.008, 0.1);
      then = now;
      const y = window.scrollY, vh = window.innerHeight, vw = document.documentElement.clientWidth;
      // Pixels a second, eased so that the bend settles instead of snapping flat.
      speed += ((y - before) / dt - speed) * Math.min(1, dt * 8);
      before = y;
      if (Math.abs(speed) < 8) speed = 0;
      const bend = clamp(speed / 260, -9, 9);
      // At the very end of the page the last rows cannot travel further up, so they relax.
      const room = clamp((document.documentElement.scrollHeight - vh - y) / 240, 0, 1);

      for (const el of targets()) {
        const list = el.parentElement!;
        const at = place(el), group = place(list);
        const top = at.top - y;
        if (top > vh || top + el.offsetHeight < 0) continue;
        const near = clamp((top + Math.min(el.offsetHeight, 160) / 2 - vh * 0.55) / (vh * 0.45), 0, 1) * room;
        // Never wider than the screen has room for.
        const margin = Math.max(0, Math.min(group.left, vw - group.left - list.offsetWidth) - 4);
        const widest = Math.min(0.12, (2 * margin) / Math.max(1, list.offsetWidth));
        const scale = 1 + near * near * widest;
        const angle = bend * clamp((top + el.offsetHeight / 2 - vh / 2) / (vh / 2), -1, 1);
        // The whole row widens about its own middle, so neighbours never overlap.
        const shift = (at.left + el.offsetWidth / 2 - (group.left + list.offsetWidth / 2)) * (scale - 1);
        if (scale < 1.001 && Math.abs(angle) < 0.05) {
          if (moved.delete(el)) rest(el);
          continue;
        }
        el.style.transition = "border-color .2s, box-shadow .35s";
        el.style.transform = `perspective(900px) rotateX(${angle.toFixed(2)}deg) translateX(${shift.toFixed(1)}px) scaleX(${scale.toFixed(4)})`;
        moved.add(el);
      }
      if (speed) schedule();
    };
    const schedule = () => { frame ||= requestAnimationFrame(draw); };
    const onScroll = () => { if (!frame) then = performance.now() - 16; schedule(); };
    const reset = () => { for (const el of moved) rest(el); moved.clear(); schedule(); };

    const mode = new MutationObserver(reset);
    mode.observe(document.documentElement, { attributes: true, attributeFilter: ["data-fx"] });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", reset);
    schedule();
    return () => {
      mode.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", reset);
      cancelAnimationFrame(frame);
      for (const el of moved) rest(el);
    };
  }, []);
}
