/** Tiny constants module (no dependencies) so the browser form does not pull in Zod. */
export const CONTACT_LIMITS = { name: 120, email: 254, messageMin: 10, messageMax: 4000 } as const;
