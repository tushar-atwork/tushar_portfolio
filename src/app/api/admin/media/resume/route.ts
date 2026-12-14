import { requireAdminApi } from "@/lib/auth/require-admin";
import { revalidateContent } from "@/lib/cms/revalidate";
import { writeAuditLog } from "@/lib/data/audit";
import { removeResume, saveResume } from "@/lib/data/private-docs";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit/limiter";
import { json } from "../../content/_lib";

export const dynamic = "force-dynamic";

/** Vercel caps request bodies at 4.5 MB. */
const MAX_BYTES = 4 * 1024 * 1024;

async function changed(summary: string) {
  await writeAuditLog({ action: "settings_change", entityType: "settings", entityId: "settings", summary, changedFields: ["resume"] });
  revalidateContent("settings");
}

/** The body is the PDF itself. Admin session + CSRF + Origin. */
export async function PUT(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;
  const limit = await checkRateLimit("uploadSession", auth.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const tooBig = () => json({ error: "payload_too_large", message: "The PDF must be 4 MB or smaller." }, 413);
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BYTES) return tooBig();
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return tooBig();
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return json({ error: "validation", message: "Choose a PDF file." }, 422);
  await saveResume(bytes);
  await changed("Uploaded a new resume");
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;
  await removeResume();
  await changed("Removed the uploaded resume");
  return json({ ok: true });
}
