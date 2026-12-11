import "server-only";
import { z } from "zod";

/**
 * Server-side environment validation. Never import this from client code
 * (`server-only` enforces that at build time). Validation is lazy so that
 * `next build` and tests do not need production secrets; call `getServerEnv()`
 * where a value is actually needed. Error messages list variable NAMES only,
 * never values.
 */

const RESERVED_ADMIN_SEGMENTS = new Set([
  "admin", "admin-console", "api", "login", "dashboard", "_next", "sitemap.xml", "robots.txt",
]);

const bool = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Core
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, "must be a mongodb:// or mongodb+srv:// URI"),
  MONGODB_DB: z.string().min(1).default("portfolio"),
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters"),
  IP_HASH_SECRET: z.string().min(32, "must be at least 32 characters"),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),

  // Admin
  ADMIN_PATH: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{7,63}$/, "8-64 chars of a-z, 0-9 and '-'")
    .refine((v) => !RESERVED_ADMIN_SEGMENTS.has(v), "is a reserved path segment"),
  ADMIN_USERNAME: z.string().regex(/^[A-Za-z0-9._-]{3,64}$/, "3-64 chars of letters, digits, . _ -"),
  ADMIN_PASSWORD_HASH: z.string().startsWith("$argon2id$", "must be an Argon2id hash"),

  // Later phases: optional until the feature that needs them is built.
  CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  AI_ENABLED: bool.default(true),

  // Optional: enables /api/diag/client-ip (deployment verification only). Unset it afterwards.
  DIAG_TOKEN: z.string().min(24).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

type EnvKey = keyof ServerEnv;

/**
 * Validates only the variables a module needs, so e.g. the database client
 * does not demand admin credentials, and CLI scripts stay lightweight.
 */
export function parseEnvSubset<K extends EnvKey>(
  keys: readonly K[],
  source: Record<string, string | undefined>,
): Pick<ServerEnv, K> {
  const mask = Object.fromEntries(keys.map((k) => [k, true]));
  const result = serverEnvSchema.pick(mask as never).safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data as unknown as Pick<ServerEnv, K>;
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
