import { isNodeId, type NodeId } from "./nodes.ts";

/**
 * The ONLY way an external caller (the chatbot) may point the visitor at a section.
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
