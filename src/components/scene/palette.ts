import type { SceneTheme } from "@/lib/universe/store";

/** Scene colours per theme (matches the 2D site tokens in globals.css). */
export const PALETTE: Record<SceneTheme, { background: string; star: string; starOpacity: number; core: string; line: string; lineOpacity: number; additive: boolean; ambient: number }> = {
  dark: { background: "#0b0b12", star: "#ffffff", starOpacity: 0.85, core: "#8b8bff", line: "#8b8bff", lineOpacity: 0.22, additive: true, ambient: 0.5 },
  light: { background: "#eceefb", star: "#3b3f8f", starOpacity: 0.6, core: "#4f46e5", line: "#4f46e5", lineOpacity: 0.3, additive: false, ambient: 1.1 },
};
