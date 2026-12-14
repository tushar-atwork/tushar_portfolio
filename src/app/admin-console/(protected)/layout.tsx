import { LOGIN_PAGE_PATH } from "@/lib/auth/config";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { AdminNav, type NavGroup } from "./_components/admin-nav";
import { SessionActions } from "./session-actions";

export const dynamic = "force-dynamic";

const GROUPS: [string, [string, string][]][] = [
  ["Overview", [["", "Dashboard"], ["messages", "Messages"]]],
  ["Content", [["profile", "Profile"], ["projects", "Projects"], ["ai-lab", "AI Lab"], ["skills", "Skills"], ["experience", "Experience"], ["notes", "AI notes"]]],
  ["Setup", [["assistant", "AI assistant"], ["resume", "Resume"], ["settings", "Site & display"], ["audit", "Audit log"]]],
];

// First check. Layouts do not re-render on client navigation, so every page
// below ALSO calls requireAdminPage() itself.
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  // Content types share one route, so their segment is the entity name itself.
  const groups: NavGroup[] = GROUPS.map(([title, links]) => ({
    title,
    links: links.map(([sub, label]) => ({ href: adminHref(sub), label, segment: sub || null })),
  }));
  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <p className="admin-brand">Studio</p>
        <AdminNav groups={groups} />
        <div className="admin-side-foot">
          <a href="/" target="_blank" rel="noopener">View site ↗</a>
          <SessionActions csrfToken={session.csrfToken} loginHref={LOGIN_PAGE_PATH} />
        </div>
      </aside>
      <main id="main" className="admin-main">{children}</main>
    </div>
  );
}
