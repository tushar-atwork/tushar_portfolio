import Link from "next/link";
import type { NavItem } from "@/lib/site/data";

export function SiteHeader({ name, nav }: { name: string; nav: NavItem[] }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand">{name}</Link>
        <nav aria-label="Primary">
          <ul>
            {nav.map((item) => (<li key={item.id}><Link href={item.href}>{item.label}</Link></li>))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
