import { isNodeId, type NodeId } from "./nodes.ts";
import { useUniverseStore } from "./store.ts";

/**
 * The ONLY way an external caller (the Phase 8 chatbot) may move the camera.
 * The input is untrusted model output: it must be exactly
 * `{ type: "focusNode", nodeId: <known node id> | null }`. Anything else is
 * ignored, so a model can never trigger arbitrary UI behaviour.
 */
export type FocusAction = { type: "focusNode"; nodeId: NodeId | null };

export function parseFocusAction(input: unknown): FocusAction | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const keys = Object.keys(input);
  if (keys.length !== 2 || !keys.includes("type") || !keys.includes("nodeId")) return null;
  const { type, nodeId } = input as { type: unknown; nodeId: unknown };
  if (type !== "focusNode") return null;
  if (nodeId !== null && !isNodeId(nodeId)) return null;
  return { type: "focusNode", nodeId };
}

/** Validates, then applies. Returns whether the camera moved. */
export function applyFocusAction(input: unknown): boolean {
  const action = parseFocusAction(input);
  return action ? useUniverseStore.getState().focusNode(action.nodeId) : false;
}
