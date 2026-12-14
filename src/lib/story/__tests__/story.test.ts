import { describe, expect, it } from "vitest";
import { prepareSettingsUpdate } from "../../cms/validation.ts";
import { settingsPublicSchema, storySchema } from "../../db/schemas.ts";
import { CHAPTER_IDS, DEFAULT_PREP_ACTIVITIES, resolveStory } from "../config.ts";
import { projectAt, storyAt } from "../progress.ts";
import { blendPoses, BODY, poseDef } from "../poses.ts";
import { CHAPTER_KEYS, POSES, route, sample } from "../timeline.ts";
import { HALL_Z, STATIONS } from "../world.ts";

const ids = [...CHAPTER_IDS];
const steps = Array.from({ length: ids.length * 200 + 1 }, (_, i) => i / 200);

describe("timeline", () => {
  it("gives the same frames backwards as forwards", () => {
    const forward = steps.map((s) => sample(ids, s));
    const backward = [...steps].reverse().map((s) => sample(ids, s)).reverse();
    expect(backward).toEqual(forward);
  });

  it("never jumps: small scroll steps move the character and camera only a little", () => {
    let previous = sample(ids, 0);
    for (const s of steps.slice(1)) {
      const f = sample(ids, s);
      // Separate sets are cut between, behind a transition; continuity only applies within one.
      if (f.set !== previous.set) { previous = f; continue; }
      expect(Math.hypot(f.x - previous.x, f.z - previous.z), `character at ${s}`).toBeLessThan(0.3);
      expect(Math.hypot(...f.camera.position.map((v, i) => v - previous.camera.position[i]!)), `camera at ${s}`).toBeLessThan(0.3);
      expect(Object.values(f.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
      previous = f;
    }
  });

  it("keys are in order, and arriving on a chapter shows its opening pose", () => {
    ids.forEach((id, i) => {
      const keys = CHAPTER_KEYS[id];
      expect(keys[0]!.at).toBe(0);
      for (let k = 1; k < keys.length; k++) expect(keys[k]!.at).toBeGreaterThan(keys[k - 1]!.at);
      expect(sample(ids, i).weights).toEqual({ [keys[0]!.pose]: 1 });
    });
  });

  it("starts and ends the day asleep in bed", () => {
    for (const s of [0, ids.length]) {
      const f = sample(ids, s);
      expect([f.x, f.z]).toEqual([...STATIONS.bed.at]);
      expect(f.weights).toEqual({ sleep: 1 });
    }
  });

  it("still works when content chapters are missing", () => {
    const few = ["wake", "break", "contact"] as const;
    expect(sample(few, 1).weights).toEqual({ eat: 1 });
    expect(sample(few, 99).chapter).toBe("contact");
  });

  it("walks between rooms along the hall, not through the partitions", () => {
    const path = route("window", "mirror");
    expect(path.some(([, z]) => z === HALL_Z)).toBe(true);
  });
});

describe("scroll mapping", () => {
  const starts = [0, 1000, 2500];

  it("is a fraction through each chapter and never decreases", () => {
    expect(storyAt(0, starts, 3000)).toBe(0);
    expect(storyAt(500, starts, 3000)).toBe(0.5);
    expect(storyAt(1000, starts, 3000)).toBe(1);
    expect(storyAt(2750, starts, 3000)).toBe(2.5);
    expect(storyAt(3000, starts, 3000)).toBe(3);
    let last = 0;
    for (let y = -100; y <= 3200; y += 25) {
      const s = storyAt(y, starts, 3000);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
    expect(storyAt(10, [], 0)).toBe(0);
  });

  it("flips through every project once", () => {
    const seen = new Set(Array.from({ length: 101 }, (_, i) => projectAt(i / 100, 4)));
    expect([...seen]).toEqual([0, 1, 2, 3]);
    expect(projectAt(0.5, 0)).toBe(0);
  });
});

describe("story text from the CMS", () => {
  it("uses defaults for anything left out or blank", () => {
    const story = resolveStory({ chapters: { break: { caption: "" } }, prepActivities: [] });
    expect(story.chapter("break").caption).toBe("Lunch, away from the screen.");
    expect(story.prepActivities).toEqual(DEFAULT_PREP_ACTIVITIES);
    expect(resolveStory({ chapters: { prep: { title: "Mine" } } }).chapter("prep").title).toBe("Mine");
  });

  it("is validated strictly on write", () => {
    expect(prepareSettingsUpdate(null, { story: { siteTitle: "A day", chapters: { wake: { title: "Up" } } } }).ok).toBe(true);
    for (const story of [{ nope: 1 }, { chapters: { nope: {} } }, { chapters: { wake: { html: "<b>" } } }, { prepActivities: Array(9).fill("x") }, { siteTitle: "x".repeat(121) }]) {
      expect(prepareSettingsUpdate(null, { story }).ok, JSON.stringify(story)).toBe(false);
    }
    expect(storySchema.safeParse({}).success).toBe(true);
  });

  it("a damaged stored story does not take the other settings down", () => {
    const parsed = settingsPublicSchema.parse({
      story: { chapters: 5 }, scene: { nodes: [{ id: "work", label: "Work", position: [0, 0, 0] }] }, seo: { siteTitle: "T", description: "" },
    });
    expect(parsed.story).toBeUndefined();
    expect(parsed.seo.siteTitle).toBe("T");
  });
});

describe("poses", () => {
  it("never asks a hand to go further than the arm can reach", () => {
    const [sx, sy, sz] = BODY.shoulder;
    for (const pose of POSES) {
      for (let t = 0; t < 12; t += 0.1) {
        const def = poseDef(pose, t, (t % 1));
        if (!def || def.lie) continue;
        for (const [hand, side] of [[def.handL, 1], [def.handR, -1]] as const) {
          if (!hand) continue;
          // Leaning forward carries the shoulder forward by about 0.45 m per radian.
          const distance = Math.hypot(hand[0] - side * sx, hand[1] - ((def.hip ?? BODY.hip) + sy), hand[2] - sz - (def.torso ?? 0) * 0.45);
          expect(distance, `${pose} at ${t.toFixed(1)}`).toBeLessThanOrEqual(BODY.arm + 0.01);
        }
      }
    }
  });

  it("combines hips by weight and leaves unplaced limbs to the clips", () => {
    const half = blendPoses({ walk: 0.5, sit: 0.5 }, 0, 1);
    expect(half.hip).toBeCloseTo((BODY.hip + 0.48) / 2, 5);
    expect(half.limbs.footL.weight).toBeCloseTo(0.5, 5);
    expect(blendPoses({ walk: 1 }, 0, 1).limbs.handR.weight).toBe(0);
  });
});

describe("wall clock time", () => {
  it("follows the chapter, and reads later once at the gym", () => {
    expect(sample(ids, 0).clock).toBe(6 * 60 + 30);
    const gym = ids.indexOf("gym");
    expect(sample(ids, gym + 0.2).clock).toBe(18 * 60);
    expect(sample(ids, gym + 0.7).clock).toBe(19 * 60);
    expect(sample(ids, ids.length).clock).toBe(23 * 60);
  });
});
