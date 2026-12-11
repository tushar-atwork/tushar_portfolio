/** Where images can be attached. Pure data (shared by server and admin UI). */
export const MEDIA_TARGETS = {
  "projects.screenshots": { label: "Screenshots", folder: "projects", max: 20, single: false, needsId: true, altRequired: true },
  "ai-lab.media": { label: "Images", folder: "ai-lab", max: 20, single: false, needsId: true, altRequired: true },
  "profile.avatar": { label: "Avatar", folder: "profile", max: 1, single: true, needsId: false, altRequired: true },
  "settings.og": { label: "Default social share image", folder: "site", max: 1, single: true, needsId: false, altRequired: false },
} as const;

export type MediaTarget = keyof typeof MEDIA_TARGETS;
export const MEDIA_TARGET_KEYS = Object.keys(MEDIA_TARGETS) as MediaTarget[];
export const isMediaTarget = (v: unknown): v is MediaTarget => typeof v === "string" && v in MEDIA_TARGETS;

export const MEDIA_ROOT = "portfolio";
/** SVG is excluded on purpose: it can carry script. */
export const ALLOWED_FORMATS = ["jpg", "jpeg", "png", "webp", "avif", "gif"] as const;
export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"] as const;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PIXELS = 50_000_000;

export type ImageInput = { publicId: string; alt: string; caption?: string };
export type ImageItem = ImageInput & { width?: number; height?: number };

/** Only IDs inside our own folder for that target are ever accepted. */
export function publicIdPattern(target: MediaTarget): RegExp {
  return new RegExp(`^${MEDIA_ROOT}/${MEDIA_TARGETS[target].folder}/[A-Za-z0-9_-]{6,100}$`);
}
