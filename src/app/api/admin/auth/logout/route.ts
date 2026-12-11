import { serializeClearedSessionCookie } from "@/lib/auth/request-guards";
import { requireAdminApi } from "@/lib/auth/require-admin";
import { revokeSession } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/data/audit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if (!guard.ok) return guard.response;
  await revokeSession(guard.session.jti);
  await writeAuditLog({ action: "logout", entityType: "session", summary: "Admin signed out" });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store", "Set-Cookie": serializeClearedSessionCookie() } });
}