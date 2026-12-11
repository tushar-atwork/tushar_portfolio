import "server-only";
import { parseEnvSubset } from "../env.ts";

/** Whether the assistant is configured at all (feature switch and API key). The widget is hidden otherwise. */
export function chatAvailable(): boolean {
  try {
    const env = parseEnvSubset(["AI_ENABLED", "GOOGLE_GENERATIVE_AI_API_KEY"], process.env);
    return env.AI_ENABLED && !!env.GOOGLE_GENERATIVE_AI_API_KEY;
  } catch {
    return false;
  }
}
