/** Social link icons: the built-in set and how one is chosen. Pure data, safe on the client. */
export const SOCIAL_ICONS = {
  github: "GitHub",
  linkedin: "LinkedIn",
  x: "X (Twitter)",
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
  website: "Website (globe)",
} as const;

export type SocialIconName = keyof typeof SOCIAL_ICONS;
export const SOCIAL_ICON_CHOICES = [...(Object.keys(SOCIAL_ICONS) as SocialIconName[]), "custom", "none"] as const;
export type SocialIconChoice = (typeof SOCIAL_ICON_CHOICES)[number];

/** An uploaded icon is kept as a small PNG inside the link itself. */
export const ICON_IMAGE_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
export const ICON_IMAGE_MAX = 40_000;

const HOSTS: Array<[SocialIconName, string[]]> = [
  ["github", ["github.com"]],
  ["linkedin", ["linkedin.com", "lnkd.in"]],
  ["x", ["x.com", "twitter.com"]],
  ["youtube", ["youtube.com", "youtu.be"]],
  ["instagram", ["instagram.com"]],
  ["facebook", ["facebook.com", "fb.com"]],
];

export function detectSocialIcon(url: string): SocialIconName | null {
  let host: string;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  return HOSTS.find(([, domains]) => domains.some((d) => host === d || host.endsWith(`.${d}`)))?.[0] ?? null;
}

export type LinkIcon = { url: string; icon?: string | undefined; iconImage?: string | undefined };

/** What to draw next to a link; null means a plain text button. */
export function resolveSocialIcon({ url, icon, iconImage }: LinkIcon): { image: string } | { name: SocialIconName } | null {
  if (icon === "none") return null;
  if (icon === "custom" && iconImage && ICON_IMAGE_PATTERN.test(iconImage)) return { image: iconImage };
  if (icon && icon in SOCIAL_ICONS) return { name: icon as SocialIconName };
  const found = detectSocialIcon(url);
  return found ? { name: found } : null;
}
