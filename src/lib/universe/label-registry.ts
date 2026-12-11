import type { NodeId } from "./nodes.ts";

/**
 * DOM elements for the floating node labels. The render loop moves them
 * directly (transform), so positions update every frame without React renders.
 */
export const labelRegistry = new Map<NodeId, HTMLElement>();
