import { create } from "zustand";
import { isNodeId, type NodeId, type UniverseNode } from "./nodes.ts";

export type UniverseMode = "checking" | "idle" | "3d" | "2d";
export type SceneTheme = "light" | "dark";

type State = {
  nodes: UniverseNode[];
  /** The node whose panel is open, or null for the overview. */
  active: NodeId | null;
  hovered: NodeId | null;
  mode: UniverseMode;
  reducedMotion: boolean;
  theme: SceneTheme;
  /** Small or low-power device: fewer stars, lower pixel ratio. */
  lowPower: boolean;
  /** Why the 3D view is not running (shown to the visitor), if relevant. */
  note: string | null;
  setNodes(nodes: UniverseNode[]): void;
  /** Returns false (and changes nothing) when the node does not exist in this universe. */
  focusNode(id: NodeId | null): boolean;
  setHovered(id: NodeId | null): void;
  setMode(mode: UniverseMode): void;
  setReducedMotion(v: boolean): void;
  setTheme(theme: SceneTheme): void;
  setLowPower(v: boolean): void;
  setNote(note: string | null): void;
};

/** Scene state (Zustand). Read per frame with getState() so the render loop never triggers React renders. */
export const useUniverseStore = create<State>((set, get) => ({
  nodes: [],
  active: null,
  hovered: null,
  mode: "checking",
  reducedMotion: false,
  theme: "dark",
  lowPower: false,
  note: null,
  setNodes: (nodes) => set((s) => ({ nodes, active: s.active && nodes.some((n) => n.id === s.active) ? s.active : null })),
  focusNode: (id) => {
    if (id !== null && !get().nodes.some((n) => n.id === id)) return false;
    set({ active: id });
    return true;
  },
  setHovered: (hovered) => set({ hovered }),
  setMode: (mode) => set({ mode }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setTheme: (theme) => set({ theme }),
  setLowPower: (lowPower) => set({ lowPower }),
  setNote: (note) => set({ note }),
}));

export { isNodeId };
