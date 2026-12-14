import "server-only";
import { parseEnvSubset } from "../env.ts";

/**
 * Whether to show the assistant: always, unless AI_ENABLED switches it off. A
 * missing API key or a disabled setting is reported inside the panel (the chat
 * route answers 503), so visitors can still find it and use the contact form.
 */
export function chatAvailable(): boolean {
  try {
    return parseEnvSubset(["AI_ENABLED"], process.env).AI_ENABLED;
  } catch {
    return false;
  }
}
