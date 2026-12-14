"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

export type NavGroup = { title: string; links: { href: string; label: string; segment: string | null }[] };

export function AdminNav({ groups }: { groups: NavGroup[] }) {
  // The segment below this layout, which is the same whatever private address the page is served at.
  const current = useSelectedLayoutSegment();
  return (
    <nav aria-label="Admin" className="admin-nav">
      {groups.map((group) => (
        <div key={group.title}>
          <p>{group.title}</p>
          <ul>
            {group.links.map((l) => (
              <li key={l.label}><Link href={l.href} aria-current={current === l.segment ? "page" : undefined}>{l.label}</Link></li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
