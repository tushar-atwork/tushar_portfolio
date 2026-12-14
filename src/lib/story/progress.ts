/**
 * Scroll position -> story value. Story value `i + f` means "a fraction f of the
 * way through the i-th chapter on the page". Measured per section, so longer CMS
 * text makes a chapter longer without putting the animation out of step.
 */
export function storyAt(scrollY: number, starts: readonly number[], maxScroll: number): number {
  const n = starts.length;
  if (n === 0) return 0;
  for (let i = n - 1; i >= 0; i--) {
    const start = starts[i]!;
    if (scrollY < start && i > 0) continue;
    // The last chapter cannot scroll its own top past the end of the page, so it runs to maxScroll.
    const end = i === n - 1 ? Math.max(maxScroll, start + 1) : starts[i + 1]!;
    return i + Math.min(1, Math.max(0, (scrollY - start) / Math.max(1, end - start)));
  }
  return 0;
}

/** Which project the laptop shows at this point of the project chapter. */
export function projectAt(local: number, count: number): number {
  if (count <= 1) return 0;
  const f = Math.min(0.999, Math.max(0, (local - 0.1) / 0.65));
  return Math.floor(f * count);
}

/** The scroll position where the story is over: the portfolio starts to appear, or the page ends. */
export function storyEnd(): number {
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const finale = document.getElementById("portfolio");
  return finale?.offsetHeight ? Math.min(end, finale.getBoundingClientRect().top + window.scrollY - window.innerHeight) : end;
}
