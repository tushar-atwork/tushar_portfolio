/**
 * Point clouds for the home page particle field. Pure maths (no Three.js), so it
 * can be unit tested. Every shape returns exactly `count` xyz triples within a
 * radius of about 3.5 units, so any shape can morph into any other.
 */
export const SHAPE_NAMES = ["sphere", "monogram", "cube", "knot", "helix", "galaxy", "wave"] as const;
export type ShapeName = (typeof SHAPE_NAMES)[number];

/** Shapes that read correctly from every side and can therefore spin freely. */
export const SPINNING_SHAPES: ReadonlySet<ShapeName> = new Set(["sphere", "cube", "knot", "helix"]);

/** Which shape each home page section shows. */
export const SECTION_SHAPES: ReadonlyArray<readonly [sectionId: string, shape: ShapeName]> = [
  ["about", "monogram"],
  ["work", "cube"],
  ["skills", "knot"],
  ["experience", "helix"],
  ["ai-lab", "galaxy"],
  ["contact", "wave"],
];

/** Small deterministic PRNG so the same points appear on every visit (and in tests). */
export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0]![0]! + parts.at(-1)![0]! : (parts[0]?.[0] ?? "T")).toUpperCase();
}

type Point = [number, number, number];

/** `glyph` holds points inside the monogram letters, in the range -1..1; without it the monogram is a ring. */
export function makeShape(name: ShapeName, count: number, glyph: ReadonlyArray<readonly [number, number]> = []): Float32Array {
  const rand = mulberry32(SHAPE_NAMES.indexOf(name) + 7);
  const jitter = (amount: number) => (rand() - 0.5) * amount;
  const tau = Math.PI * 2;

  const point = (i: number): Point => {
    const u = i / count;
    switch (name) {
      case "sphere": {
        // Fibonacci sphere: even coverage without clumps at the poles.
        const y = 1 - 2 * ((i + 0.5) / count);
        const r = Math.sqrt(1 - y * y);
        const a = i * Math.PI * (3 - Math.sqrt(5));
        return [Math.cos(a) * r * 3, y * 3, Math.sin(a) * r * 3];
      }
      case "monogram": {
        if (glyph.length === 0) {
          const a = u * tau;
          return [Math.cos(a) * 2.8 + jitter(0.3), Math.sin(a) * 2.8 + jitter(0.3), jitter(0.5)];
        }
        const [x, y] = glyph[Math.floor(rand() * glyph.length)]!;
        return [x * 3.4 + jitter(0.08), y * 3.4 + jitter(0.08), jitter(0.6)];
      }
      case "cube": {
        // Points along the edges and across the faces of a cube.
        const face = i % 6, s = 2.2;
        const a = jitter(2) * s, b = rand() < 0.45 ? (rand() < 0.5 ? -s : s) : jitter(2) * s;
        const c = face % 2 === 0 ? -s : s;
        const axis = Math.floor(face / 2);
        return axis === 0 ? [c, a, b] : axis === 1 ? [b, c, a] : [a, b, c];
      }
      case "knot": {
        const t = u * tau;
        const r = 2 + Math.cos(3 * t);
        return [r * Math.cos(2 * t) + jitter(0.35), r * Math.sin(2 * t) + jitter(0.35), -Math.sin(3 * t) * 1.3 + jitter(0.35)];
      }
      case "helix": {
        const t = u * tau * 3.5;
        const y = (u - 0.5) * 7;
        if (i % 7 === 0) { // rungs between the two strands
          const k = jitter(2);
          const step = Math.floor(t * 3) / 3;
          return [Math.cos(step) * 1.7 * k, y, Math.sin(step) * 1.7 * k];
        }
        const phase = i % 2 === 0 ? 0 : Math.PI;
        return [Math.cos(t + phase) * 1.7 + jitter(0.15), y, Math.sin(t + phase) * 1.7 + jitter(0.15)];
      }
      case "galaxy": {
        const r = 0.3 + Math.pow(rand(), 0.7) * 3.4;
        const a = (i % 3) * (tau / 3) + r * 1.5 + jitter(0.7) / r;
        // Tilted towards the viewer so the spiral arms are visible.
        const x = Math.cos(a) * r, z = Math.sin(a) * r, y = jitter(0.35);
        return [x, y * 0.5 - z * 0.62, y * 0.62 + z * 0.5];
      }
      case "wave": {
        const side = Math.ceil(Math.sqrt(count));
        const x = ((i % side) / side - 0.5) * 8;
        const z = (Math.floor(i / side) / side - 0.5) * 5;
        const y = Math.sin(x * 1.3) * 0.5 + Math.cos(z * 1.7) * 0.4;
        return [x, y - z * 0.55 - 0.6, z * 0.6];
      }
    }
  };

  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) out.set(point(i), i * 3);
  return out;
}

/** The morph progress of one particle: particles with a higher seed set off later. Mirrors the vertex shader. */
export function morphProgress(mix: number, seed: number): number {
  const m = Math.min(1, Math.max(0, mix * 1.4 - seed * 0.4));
  return m * m * (3 - 2 * m);
}
