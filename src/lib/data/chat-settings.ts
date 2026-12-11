import "server-only";
import { getCollections } from "../db/collections.ts";
import { settingsDocSchema } from "../db/schemas.ts";

/**
 * Private chatbot limits (token budgets, per-IP caps). Server-side only: these
 * values are never part of the public settings shape and never reach the browser.
 */
export type ChatSettings = ReturnType<typeof settingsDocSchema.shape.chat.parse>;

export async function getChatSettings(): Promise<ChatSettings> {
  const doc = await (await getCollections()).settings.findOne({ _id: "settings" } as never, { projection: { chat: 1 } });
  const parsed = settingsDocSchema.shape.chat.safeParse((doc as { chat?: unknown } | null)?.chat);
  return parsed.success ? parsed.data : settingsDocSchema.shape.chat.parse(undefined);
}
