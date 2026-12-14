/**
 * Security headers applied to every response (see next.config.ts).
 *
 * CSP note: Next.js emits inline bootstrap scripts, so `script-src` needs
 * 'unsafe-inline' unless every page is rendered dynamically with a per-request
 * nonce. We deliberately keep public pages statically rendered for performance,
 * so a nonce-based CSP is a documented limitation (see PROJECT_STATUS.md).
 */

export type Header = { key: string; value: string };

export function buildCsp(isDev: boolean): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
    "font-src": ["'self'", "data:"],
    // api.cloudinary.com: signed direct uploads from the admin UI (the API secret never reaches the browser).
    "connect-src": ["'self'", "https://api.cloudinary.com", ...(isDev ? ["ws:", "http://localhost:*"] : [])],
    "media-src": ["'self'", "https://res.cloudinary.com"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    ...(isDev ? {} : { "upgrade-insecure-requests": [] }),
  };
  return Object.entries(directives)
    .map(([name, values]) => (values.length ? `${name} ${values.join(" ")}` : name))
    .join("; ");
}

/** The resume alone may be framed, and only by this site: it is what the preview window shows. */
export const RESUME_FRAME_HEADERS: Header[] = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

export function securityHeaders(isDev: boolean): Header[] {
  return [
    { key: "Content-Security-Policy", value: buildCsp(isDev) },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
}
