import { serializeClearedSessionCookie } from "@/lib/auth/request-guards";
import { requireAdminApi } from "@/lib/auth/require-admin";
import { revokeAllSessions } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/data/audit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireAdminApi(request);
  if (!guard.ok) return guard.response;
  const revoked = await revokeAllSessions();
  await writeAuditLog({ action: "revoke_sessions", entityType: "session", summary: `Revoked ${revoked} session(s)` });
  return Response.json({ ok: true, revoked }, { headers: { "Cache-Control": "no-store", "Set-Cookie": serializeClearedSessionCookie() } });
}