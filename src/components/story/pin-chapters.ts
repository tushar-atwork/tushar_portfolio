/**
 * With the 3D scene running, each chapter's text stays in one place beside the
 * action while its own stretch of the page scrolls past, so there is always one
 * chapter on screen and never a gap. One GSAP timeline per chapter, scrubbed by
 * ScrollTrigger, fades it in as its activity begins, pans it if it is taller
 * than the screen, and fades it out for the next one.
 *
 * The HTML stays where it is; without this module it is an ordinary page.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { storyEnd } from "@/lib/story/progress";

gsap.registerPlugin(ScrollTrigger);

/** Space kept clear under the text for the floating buttons. */
const FOOT = 64;
const HEAD = 16;

export type PinnedChapters = { destroy: () => void; refresh: () => void };

export function pinChapters(ids: readonly string[]): PinnedChapters {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = window.matchMedia("(max-width: 720px)");
  let context: gsap.Context | null = null;
  let sizes = "";

  const chapters = () => ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el)
    .map((section) => ({ section, inner: section.querySelector<HTMLElement>(".chapter-inner")! }));

  /** Pixels hidden behind the header and, on phones, the scene. */
  const covered = () => (document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 0)
    + (narrow.matches ? document.querySelector<HTMLElement>(".fx-layer")?.offsetHeight ?? 0 : 0);

  const measure = () => [window.innerWidth, window.innerHeight, ...chapters().map((c) => c.inner.offsetHeight)].join(",");

  const clear = () => {
    context?.revert();
    context = null;
    for (const { section, inner } of chapters()) {
      section.style.minHeight = "";
      inner.removeAttribute("data-pinned");
      inner.removeAttribute("data-active");
    }
  };

  const build = () => {
    clear();
    const list = chapters();
    const top = covered();
    const area = window.innerHeight - top - HEAD - FOOT;

    // Pin first: a fixed column is narrower than the flow, so heights are read after.
    list.forEach(({ inner }, i) => {
      // On phones the contact form stays in the page: a fixed form and the on-screen keyboard do not mix.
      if (!(narrow.matches && i === list.length - 1)) inner.setAttribute("data-pinned", "");
    });
    const overflow = list.map(({ inner }) => (inner.hasAttribute("data-pinned") ? Math.max(0, inner.offsetHeight - area) : 0));
    list.forEach(({ section }, i) => {
      // Tall content gets enough scroll to be read at about the normal speed.
      const needed = overflow[i]! > 0 ? overflow[i]! + window.innerHeight * 0.7 : 0;
      section.style.minHeight = needed ? `max(var(--chapter-h), ${Math.round(needed)}px)` : "";
    });

    const starts = list.map(({ section }) => section.getBoundingClientRect().top + window.scrollY - top);
    const max = storyEnd();

    const lengths = starts.map((s, i) => Math.max(1, (i === list.length - 1 ? max : starts[i + 1]!) - Math.max(0, s)));
    const fades = lengths.map((length) => Math.min(160, length * 0.12));

    context = gsap.context(() => {
      list.forEach(({ inner }, i) => {
        if (!inner.hasAttribute("data-pinned")) return;
        const last = i === list.length - 1;
        const start = Math.max(0, starts[i]!);
        const fade = fades[i]!;
        // On screen from the very top only when nothing sits above the story.
        const first = i === 0 && starts[0]! <= 1;
        const begin = first ? 0 : start - fade;
        // It ends exactly where the next chapter begins to appear, so two are never on screen.
        const end = last ? start + lengths[i]! : starts[i + 1]! - fades[i + 1]!;
        const span = Math.max(1, end - begin);
        const rest = overflow[i]! > 0 ? 0 : Math.max(0, (area - inner.offsetHeight) / 2);
        const lift = still ? 0 : 28;
        // Read from progress, not enter/leave events: a jump right across a chapter fires neither.
        const setActive = (progress: number) => inner.toggleAttribute("data-active", (first || progress > 0) && (last || progress < 1));

        const timeline = gsap.timeline({
          scrollTrigger: {
            start: begin,
            end: begin + span,
            scrub: true,
            // Only the chapter in view takes clicks; the others are there for screen readers and the keyboard.
            onUpdate: (self) => setActive(self.progress),
          },
        });
        gsap.set(inner, { y: rest, opacity: first ? 1 : 0 });
        // Durations are pixels of scroll.
        if (!first) {
          timeline.fromTo(inner, { y: rest + lift, opacity: 0, scale: still ? 1 : 0.985 }, { y: rest, opacity: 1, scale: 1, ease: "power1.out", duration: fade }, 0);
          if (!still) timeline.from(inner.children, { y: 14, ease: "power1.out", duration: fade * 0.7, stagger: fade * 0.08 }, 0);
        }
        const panFrom = first ? 0 : fade;
        const panTo = span - (last ? fade : fade * 1.6);
        if (overflow[i]! > 0) timeline.to(inner, { y: -overflow[i]!, ease: "none", duration: Math.max(1, panTo - panFrom) }, panFrom);
        // The last chapter stays: whatever follows the story slides over it.
        if (!last) timeline.to(inner, { y: rest - overflow[i]! - (still ? 0 : 22), opacity: 0, ease: "power1.in", duration: fade, immediateRender: false }, span - fade);
        // Make the timeline exactly as long as the chapter.
        timeline.set({}, {}, span);
        setActive(timeline.scrollTrigger!.progress);
      });
    });
    sizes = measure();
  };

  build();

  // Keyboard focus can reach a chapter that is not on screen: bring the story to it.
  const onFocus = (event: FocusEvent) => {
    const inner = (event.target as HTMLElement).closest<HTMLElement>(".chapter-inner[data-pinned]");
    if (inner && !inner.hasAttribute("data-active")) inner.closest("section")!.scrollIntoView();
  };
  document.addEventListener("focusin", onFocus);

  return {
    refresh: () => { if (measure() !== sizes) build(); },
    destroy: () => { document.removeEventListener("focusin", onFocus); clear(); },
  };
}
