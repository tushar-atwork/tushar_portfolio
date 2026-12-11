/**
 * Decides whether the 3D scene should start by itself. The 2D site is always
 * available; 3D is an enhancement that must never be forced on a device that
 * cannot or should not run it.
 */
export type Capability = {
  webgl: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  lowEnd: boolean;
  smallScreen: boolean;
};

type EnvLike = {
  matchMedia?: (q: string) => { matches: boolean };
  navigator?: { connection?: { saveData?: boolean }; deviceMemory?: number; hardwareConcurrency?: number };
  hasWebGL?: () => boolean;
};

export function hasWebGL(doc: Pick<Document, "createElement"> = document): boolean {
  try {
    const canvas = doc.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function detectCapability(env: EnvLike): Capability {
  const mm = (q: string) => env.matchMedia?.(q).matches ?? false;
  const nav = env.navigator;
  return {
    webgl: env.hasWebGL ? env.hasWebGL() : false,
    reducedMotion: mm("(prefers-reduced-motion: reduce)"),
    saveData: nav?.connection?.saveData === true,
    lowEnd: (nav?.deviceMemory !== undefined && nav.deviceMemory < 4) || (nav?.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 2),
    smallScreen: mm("(max-width: 480px)"),
  };
}

/** "start" = launch automatically; "ask" = show a Launch button; "unavailable" = stay on 2D. */
export function decideStart(cap: Capability): "start" | "ask" | "unavailable" {
  if (!cap.webgl) return "unavailable";
  if (cap.reducedMotion || cap.saveData || cap.lowEnd) return "ask";
  return "start";
}
