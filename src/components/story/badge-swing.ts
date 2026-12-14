/**
 * The hanging ID card: dragging swings it, a click turns it over, and it settles
 * like a pendulum. The caller drives `step` once per frame.
 */
export function hangBadge(badge: HTMLElement) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let angle = still ? 0 : 9, speed = 0, held: { x: number; angle: number; moved: boolean } | null = null;
  const draw = () => badge.style.setProperty("--swing", `${angle.toFixed(2)}deg`);

  const down = (e: PointerEvent) => { held = { x: e.clientX, angle, moved: false }; speed = 0; badge.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!held) return;
    const dx = e.clientX - held.x;
    if (Math.abs(dx) > 4) held.moved = true;
    angle = Math.max(-35, Math.min(35, held.angle - dx * 0.15));
    draw();
  };
  const up = () => { if (held && !held.moved) badge.toggleAttribute("data-flipped"); held = null; };
  badge.addEventListener("pointerdown", down);
  badge.addEventListener("pointermove", move);
  badge.addEventListener("pointerup", up);
  badge.addEventListener("pointercancel", up);

  return {
    step() {
      if (!held && !still) { speed = (speed - angle * 0.004) * 0.985; angle += speed; }
      draw();
    },
    destroy() {
      badge.removeEventListener("pointerdown", down);
      badge.removeEventListener("pointermove", move);
      badge.removeEventListener("pointerup", up);
      badge.removeEventListener("pointercancel", up);
    },
  };
}
