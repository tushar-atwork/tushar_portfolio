import { describe, expect, it } from "vitest";
import { SCENE_NODE_IDS } from "../../db/schemas";
import { parseFocusAction } from "../actions";
import { decideStart, detectCapability } from "../capability";
import { NODE_IDS } from "../nodes";

describe("section ids", () => {
  it("stay in step with the database schema", () => {
    expect([...NODE_IDS]).toEqual([...SCENE_NODE_IDS]);
  });
});

describe("focus actions (untrusted model output)", () => {
  it("accepts exactly { type: 'focusNode', nodeId: <known id> | null }", () => {
    expect(parseFocusAction({ type: "focusNode", nodeId: "work" })).toEqual({ type: "focusNode", nodeId: "work" });
    expect(parseFocusAction({ type: "focusNode", nodeId: null })).toEqual({ type: "focusNode", nodeId: null });
  });

  it.each([
    [null], [undefined], ["focusNode"], [[]], [42],
    [{ type: "focusNode" }],
    [{ type: "focusNode", nodeId: "admin" }],
    [{ type: "focusNode", nodeId: "__proto__" }],
    [{ type: "focusNode", nodeId: ["work"] }],
    [{ type: "focusNode", nodeId: "work", extra: 1 }],
    [{ type: "navigate", nodeId: "work" }],
    [{ type: "focusNode", nodeId: "constructor" }],
  ])("rejects %j", (input) => {
    expect(parseFocusAction(input)).toBeNull();
  });
});

describe("capability", () => {
  const env = (o: { webgl?: boolean; reduced?: boolean; save?: boolean; mem?: number; cores?: number; small?: boolean } = {}) =>
    detectCapability({
      matchMedia: (q) => ({ matches: q.includes("reduced-motion") ? !!o.reduced : q.includes("max-width") ? !!o.small : false }),
      navigator: { connection: { saveData: !!o.save }, ...(o.mem !== undefined ? { deviceMemory: o.mem } : {}), ...(o.cores !== undefined ? { hardwareConcurrency: o.cores } : {}) },
      hasWebGL: () => o.webgl ?? true,
    });

  it("starts automatically only on capable devices without motion/data preferences", () => {
    expect(decideStart(env())).toBe("start");
    expect(decideStart(env({ mem: 8, cores: 8 }))).toBe("start");
  });
  it("asks first when motion is reduced, data saver is on, or the device is weak", () => {
    expect(decideStart(env({ reduced: true }))).toBe("ask");
    expect(decideStart(env({ save: true }))).toBe("ask");
    expect(decideStart(env({ mem: 2 }))).toBe("ask");
    expect(decideStart(env({ cores: 2 }))).toBe("ask");
  });
  it("never starts without WebGL", () => {
    expect(decideStart(env({ webgl: false }))).toBe("unavailable");
    expect(decideStart(env({ webgl: false, reduced: true }))).toBe("unavailable");
  });
});
