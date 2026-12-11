import Link from "next/link";
import { LOGIN_PAGE_PATH } from "@/lib/auth/config";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, ENTITY_KEYS } from "@/lib/cms/entities";
import { getContentCounts } from "@/lib/data/admin";
import { SessionActions } from "./session-actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireAdminPage();
  const counts = await getContentCounts();
  return (
    <>
      <h1>Dashboard</h1>
      <p className="muted">Everything starts as a draft. Nothing is public until you publish it.</p>
      <table>
        <caption>Content</caption>
        <thead><tr><th scope="col">Section</th><th scope="col">Drafts</th><th scope="col">Published</th></tr></thead>
        <tbody>
          <tr>
            <th scope="row"><Link href={adminHref("profile")}>Profile</Link></th>
            <td>{counts.profile.draft}</td><td>{counts.profile.published}</td>
          </tr>
          {ENTITY_KEYS.map((key) => (
            <tr key={key}>
              <th scope="row"><Link href={adminHref(key)}>{ENTITIES[key].plural}</Link></th>
              <td>{counts[key].draft}</td><td>{counts[key].published}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Session expires {session.expiresAt.toUTCString()}.</p>
      <SessionActions csrfToken={session.csrfToken} loginHref={LOGIN_PAGE_PATH} />
    </>
  );
}
