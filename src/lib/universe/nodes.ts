/**
 * Universe nodes: the pure, framework-free part (no Three.js, no zod), so the 2D
 * site, the chatbot and tests can use it without pulling any 3D code.
 * NODE_IDS mirrors SCENE_NODE_IDS in db/schemas.ts (a test keeps them equal).
 */
export const NODE_IDS = ["about", "work", "skills", "experience", "ai-lab", "contact"] as const;
export type NodeId = (typeof NODE_IDS)[number];
export const isNodeId = (v: unknown): v is NodeId => typeof v === "string" && (NODE_IDS as readonly string[]).includes(v);

export type Vec3 = [number, number, number];
export type UniverseNode = { id: NodeId; label: string; position: Vec3; color: string };

/** Layout used when Settings has none; mirrors the seed. */
export const DEFAULT_LAYOUT: Record<NodeId, { label: string; position: Vec3; color: string }> = {
  about: { label: "About", position: [-6, 2, 0], color: "#8b8bff" },
  work: { label: "Selected Work", position: [-3, -4, 2], color: "#ff8bd0" },
  skills: { label: "Skills", position: [4, -3, -1], color: "#6fe3c1" },
  experience: { label: "Experience", position: [6, 2, 1], color: "#ffc66b" },
  "ai-lab": { label: "AI Lab", position: [2, 5, -2], color: "#6bc7ff" },
  contact: { label: "Contact", position: [0, -6, -3], color: "#ff8b6b" },
};

export type SettingsNode = { id: string; label?: string; position?: number[]; color?: string | undefined; enabled?: boolean };
export type SceneConfig = { cameraDistance: number; cameraFov: number; starCount: number };
export const DEFAULT_SCENE: SceneConfig = { cameraDistance: 12, cameraFov: 55, starCount: 800 };

const HEX = /^#[0-9a-fA-F]{6}$/;
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/**
 * Nodes shown in the universe: enabled in Settings AND with published content
 * (a node that would open an empty panel is not shown). Positions are clamped
 * so a bad setting cannot push a node out of reach of the camera.
 */
export function resolveNodes(settingsNodes: SettingsNode[] | undefined, available: ReadonlySet<NodeId>): UniverseNode[] {
  const out: UniverseNode[] = [];
  for (const id of NODE_IDS) {
    if (!available.has(id)) continue;
    const s = settingsNodes?.find((n) => n.id === id);
    if (settingsNodes && s && s.enabled === false) continue;
    const d = DEFAULT_LAYOUT[id];
    const p = s?.position;
    const position: Vec3 = p && p.length === 3 && p.every(finite)
      ? [clamp(p[0]!), clamp(p[1]!), clamp(p[2]!)]
      : d.position;
    out.push({ id, label: s?.label?.trim() || d.label, position, color: s?.color && HEX.test(s.color) ? s.color : d.color });
  }
  return out;
}
const clamp = (n: number) => Math.max(-20, Math.min(20, n));

export function sceneConfig(scene: Partial<SceneConfig> | undefined): SceneConfig {
  return {
    cameraDistance: finite(scene?.cameraDistance) && scene.cameraDistance > 0 ? Math.min(60, scene.cameraDistance) : DEFAULT_SCENE.cameraDistance,
    cameraFov: finite(scene?.cameraFov) ? Math.max(20, Math.min(100, scene.cameraFov)) : DEFAULT_SCENE.cameraFov,
    starCount: finite(scene?.starCount) ? Math.max(0, Math.min(3000, Math.floor(scene.starCount))) : DEFAULT_SCENE.starCount,
  };
}
