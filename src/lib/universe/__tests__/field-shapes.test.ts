import { describe, expect, it } from "vitest";
import { initials, makeShape, morphProgress, SHAPE_NAMES } from "../field-shapes.ts";

describe("home page particle shapes", () => {
  it.each(SHAPE_NAMES)("%s returns the requested number of finite, bounded points", (name) => {
    const points = makeShape(name, 500);
    expect(points).toHaveLength(1500);
    expect(points.every((v) => Number.isFinite(v) && Math.abs(v) <= 4.5)).toBe(true);
  });

  it("is deterministic and places the monogram on the sampled letters", () => {
    expect(makeShape("galaxy", 100)).toEqual(makeShape("galaxy", 100));
    const points = makeShape("monogram", 50, [[1, -1]]);
    expect(points[0]).toBeCloseTo(3.4, 0);
    expect(points[1]).toBeCloseTo(-3.4, 0);
  });

  it("takes initials from a name", () => {
    expect(initials("Tushar Kumar")).toBe("TK");
    expect(initials("  tushar ")).toBe("T");
    expect(initials("")).toBe("T");
  });

  it("morphs every particle from fully old to fully new", () => {
    for (const seed of [0, 0.5, 1]) {
      expect(morphProgress(0, seed)).toBe(0);
      expect(morphProgress(1, seed)).toBe(1);
    }
    expect(morphProgress(0.5, 0)).toBeGreaterThan(morphProgress(0.5, 1));
  });
});
