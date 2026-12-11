import "server-only";
import { getCollections } from "../db/collections.ts";
import type { AuditLogDoc } from "../db/schemas.ts";
import { captureException } from "../monitoring.ts";

export type AuditInput = Omit<AuditLogDoc, "createdAt" | "changedFields"> & { changedFields?: string[]; now?: Date };

/**
 * Append an audit entry. A logging failure must not turn a successful security
 * action into an error, so failures are reported to monitoring and swallowed.
 */
export async function writeAuditLog(entry: AuditInput): Promise<void> {
  try {
    const { now, changedFields, ...rest } = entry;
    await (await getCollections()).auditLogs.insertOne({ ...rest, changedFields: changedFields ?? [], createdAt: now ?? new Date() });
  } catch (error) {
    captureException(error, { area: "audit-log", action: entry.action });
  }
}