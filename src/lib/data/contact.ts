import "server-only";
import { getCollections } from "../db/collections.ts";
import type { ContactMessageDoc } from "../db/schemas.ts";

/** Write side of the public contact form. Insert-only: visitors can never read or change stored messages. */
export async function saveContactMessage(doc: ContactMessageDoc): Promise<"saved" | "duplicate"> {
  try {
    await (await getCollections()).contactMessages.insertOne(doc);
    return "saved";
  } catch (error) {
    if ((error as { code?: number } | null)?.code === 11000) return "duplicate";
    throw error;
  }
}
