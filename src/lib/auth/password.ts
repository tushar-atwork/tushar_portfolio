import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id password handling. The algorithm is Argon2id by default in
 * @node-rs/argon2; verification reads the parameters from the stored hash.
 */

export const ARGON2_OPTIONS = { memoryCost: 65_536, timeCost: 3, parallelism: 1 } as const;

export async function hashPassword(password: string, options: { memoryCost?: number; timeCost?: number } = {}): Promise<string> {
  const encoded = await hash(password, { ...ARGON2_OPTIONS, ...options });
  if (!encoded.startsWith("$argon2id$")) throw new Error("Expected an Argon2id hash");
  return encoded;
}

export type PasswordCheck = "ok" | "mismatch" | "invalid_hash";

/** Never throws: a malformed hash or verifier fault is `invalid_hash` (a 503 config error), never a mismatch. */
export async function checkPassword(storedHash: string, password: string): Promise<PasswordCheck> {
  if (!storedHash.startsWith("$argon2id$")) return "invalid_hash";
  try {
    return (await verify(storedHash, password)) ? "ok" : "mismatch";
  } catch {
    // @node-rs/argon2 returns false for a wrong password and THROWS ("Decoding failed")
    // for a malformed hash, so any throw is a configuration/runtime fault, not a mismatch.
    return "invalid_hash";
  }
}