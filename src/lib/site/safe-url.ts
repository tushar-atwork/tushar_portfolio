/**
 * Defence in depth for links rendered from stored content: even though writes
 * only accept http(s), render-time output re-checks the protocol, so a record
 * written earlier (or by hand) can never produce a javascript:/data: link.
 */
export function safeHref(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Escapes `<` so JSON-LD can never break out of its script tag. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
