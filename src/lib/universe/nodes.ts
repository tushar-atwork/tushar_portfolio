/**
 * The page sections the chatbot may point to: pure and framework-free.
 * NODE_IDS mirrors SCENE_NODE_IDS in db/schemas.ts (a test keeps them equal).
 */
export const NODE_IDS = ["about", "work", "skills", "experience", "ai-lab", "contact"] as const;
export type NodeId = (typeof NODE_IDS)[number];
export const isNodeId = (v: unknown): v is NodeId => typeof v === "string" && (NODE_IDS as readonly string[]).includes(v);
