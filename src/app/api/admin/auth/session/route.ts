import { requireAdminApi } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi(request);
  if (!guard.ok) return guard.response;
  return Response.json(
    { authenticated: true, csrfToken: guard.session.csrfToken, expiresAt: guard.session.expiresAt.toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}