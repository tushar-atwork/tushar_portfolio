import "server-only";
import { getCollections } from "../db/collections.ts";
import type { StoredAudio, AudioSlot } from "../sound/catalog.ts";
import { writeAuditLog } from "./audit.ts";

/**
 * Sets (or clears) the uploaded file for one sound. Returns the file it replaced,
 * or null when settings have not been initialised.
 */
export async function setAudio(slot: AudioSlot, audio: StoredAudio | null): Promise<{ replaced: string | null } | null> {
  const { settings } = await getCollections();
  const existing = await settings.findOne({ _id: "settings" });
  if (!existing) return null;
  const field = `audio.${slot}`;
  await settings.updateOne(
    { _id: "settings" },
    audio ? { $set: { [field]: audio, updatedAt: new Date() } } : { $unset: { [field]: "" }, $set: { updatedAt: new Date() } },
  );
  await writeAuditLog({
    action: "settings_change", entityType: "settings", entityId: "settings",
    summary: `${audio ? "Replaced" : "Removed"} the ${slot} sound`, changedFields: [field],
  });
  return { replaced: existing.audio?.[slot]?.publicId ?? null };
}
