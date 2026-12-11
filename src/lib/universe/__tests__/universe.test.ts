import { beforeEach, describe, expect, it } from "vitest";
import { SCENE_NODE_IDS } from "../../db/schemas";
import { applyFocusAction, parseFocusAction } from "../actions";
import { decideStart, detectCapability } from "../capability";
import { DEFAULT_LAYOUT, NODE_IDS, resolveNodes, sceneConfig, type NodeId } from "../nodes";
import { useUniverseStore } from "../store";

const all = new Set<NodeId>(NODE_IDS);

describe("nodes", () => {
  it("node ids stay in step with the database schema", () => {
    expect([...NODE_IDS]).toEqual([...SCENE_NODE_IDS]);
    expect(Object.keys(DEFAULT_LAYOUT).sort()).toEqual([...NODE_IDS].sort());
  });

  it("shows only nodes that are enabled in Settings AND have published content", () => {
    const settings = [{ id: "about", enabled: false }, { id: "work", enabled: true }];
    const out = resolveNodes(settings, new Set<NodeId>(["about", "work", "skills"]));
    expect(out.map((n) => n.id)).toEqual(["work", "skills"]); // about disabled; skills not in settings = default on
    expect(resolveNodes(settings, new Set()).length).toBe(0); // nothing published = empty universe
  });

  it("uses Settings label, position and colour when valid, defaults otherwise", () => {
    const [n] = resolveNodes([{ id: "work", label: " My Work ", position: [1, 2, 3], color: "#112233" }], new Set<NodeId>(["work"]));
    expect(n).toMatchObject({ label: "My Work", position: [1, 2, 3], color: "#112233" });
    const [bad] = resolveNodes([{ id: "work", label: " ", position: [1, NaN, 3], color: "red" }], new Set<NodeId>(["work"]));
    expect(bad).toMatchObject({ label: DEFAULT_LAYOUT.work.label, position: DEFAULT_LAYOUT.work.position, color: DEFAULT_LAYOUT.work.color });
  });

  it("clamps positions so a bad setting cannot push a node out of reach", () => {
    const [n] = resolveNodes([{ id: "work", position: [999, -999, 5] }], new Set<NodeId>(["work"]));
    expect(n!.position).toEqual([20, -20, 5]);
  });

  it("scene config is clamped and falls back to defaults", () => {
    expect(sceneConfig(undefined)).toEqual({ cameraDistance: 12, cameraFov: 55, starCount: 800 });
    expect(sceneConfig({ cameraDistance: -3, cameraFov: 500, starCount: 1e9 })).toEqual({ cameraDistance: 12, cameraFov: 100, starCount: 3000 });
    expect(sceneConfig({ cameraDistance: NaN, cameraFov: NaN, starCount: NaN })).toEqual({ cameraDistance: 12, cameraFov: 55, starCount: 800 });
  });
});

describe("focus actions (untrusted model output)", () => {
  beforeEach(() => {
    const s = useUniverseStore.getState();
    s.setNodes(resolveNodes(undefined, all));
    s.focusNode(null);
  });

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
    expect(applyFocusAction(input)).toBe(false);
  });

  it("applies a valid action to the store, ignores nodes that are not in this universe", () => {
    expect(applyFocusAction({ type: "focusNode", nodeId: "skills" })).toBe(true);
    expect(useUniverseStore.getState().active).toBe("skills");
    useUniverseStore.getState().setNodes(resolveNodes(undefined, new Set<NodeId>(["work"])));
    expect(useUniverseStore.getState().active).toBeNull(); // its node disappeared
    expect(applyFocusAction({ type: "focusNode", nodeId: "skills" })).toBe(false);
    expect(useUniverseStore.getState().active).toBeNull();
    expect(applyFocusAction({ type: "focusNode", nodeId: null })).toBe(true);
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
