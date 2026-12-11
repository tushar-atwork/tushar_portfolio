import "server-only";
import { ObjectId } from "mongodb";
import { getCollections } from "../db/collections.ts";
import { MESSAGE_STATUSES } from "../contact/schema.ts";
import { writeAuditLog } from "./audit.ts";

/** Contact inbox. Admin only: callers must have passed requireAdminPage/Api. Message text is never written to the audit log. */

export type MessageStatus = (typeof MESSAGE_STATUSES)[number];
export type InboxItem = { id: string; name: string; email: string; message: string; status: MessageStatus; createdAt: string | null };

const toId = (id: string) => (/^[0-9a-f]{24}$/i.test(id) ? new ObjectId(id) : null);
const isStatus = (s: unknown): s is MessageStatus => (MESSAGE_STATUSES as readonly string[]).includes(s as string);
export { isStatus as isMessageStatus };

export async function listMessages(status?: MessageStatus, page = 1, pageSize = 25): Promise<{ items: InboxItem[]; page: number; hasMore: boolean; newCount: number }> {
  const p = Math.max(1, Math.floor(page));
  const s = Math.min(50, Math.max(1, Math.floor(pageSize)));
  const col = (await getCollections()).contactMessages;
  const [docs, newCount] = await Promise.all([
    col.find(status ? { status } : {}).sort({ createdAt: -1, _id: -1 }).skip((p - 1) * s).limit(s + 1).toArray(),
    col.countDocuments({ status: "new" }),
  ]);
  return {
    page: p, hasMore: docs.length > s, newCount,
    items: docs.slice(0, s).map((d) => ({
      id: String(d._id), name: d.name, email: d.email, message: d.message, status: d.status,
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : null,
    })),
  };
}

export async function countNewMessages(): Promise<number> {
  return (await getCollections()).contactMessages.countDocuments({ status: "new" });
}

export async function setMessageStatus(id: string, status: unknown): Promise<"ok" | "not_found" | "invalid"> {
  const oid = toId(id);
  if (!oid || !isStatus(status)) return "invalid";
  const res = await (await getCollections()).contactMessages.updateOne({ _id: oid }, { $set: { status } });
  if (res.matchedCount === 0) return "not_found";
  await writeAuditLog({ action: "update", entityType: "contactMessage", entityId: id, summary: `Message marked ${status}`, changedFields: ["status"] });
  return "ok";
}

/** Only archived or spam messages may be deleted, so a new message is never lost by a mis-click. */
export async function deleteMessage(id: string): Promise<"ok" | "not_found" | "invalid" | "must_archive"> {
  const oid = toId(id);
  if (!oid) return "invalid";
  const col = (await getCollections()).contactMessages;
  const doc = await col.findOne({ _id: oid }, { projection: { status: 1 } });
  if (!doc) return "not_found";
  if (doc.status !== "archived" && doc.status !== "spam") return "must_archive";
  await col.deleteOne({ _id: oid });
  await writeAuditLog({ action: "delete", entityType: "contactMessage", entityId: id, summary: "Message deleted" });
  return "ok";
}
