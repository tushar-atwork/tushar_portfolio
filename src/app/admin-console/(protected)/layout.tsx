import Link from "next/link";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

const NAV: Array<[string, string]> = [
  ["", "Dashboard"], ["profile", "Profile"], ["projects", "Projects"], ["ai-lab", "AI Lab"],
  ["skills", "Skills"], ["experience", "Experience"], ["notes", "AI notes"], ["messages", "Messages"], ["settings", "Settings"], ["audit", "Audit log"],
];

// First check. Layouts do not re-render on client navigation, so every page
// below ALSO calls requireAdminPage() itself.
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return (
    <>
      <nav aria-label="Admin" className="admin-nav">
        <ul>
          {NAV.map(([sub, label]) => (<li key={label}><Link href={adminHref(sub)}>{label}</Link></li>))}
        </ul>
      </nav>
      <main id="main">{children}</main>
    </>
  );
}
