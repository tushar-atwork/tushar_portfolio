import Link from "next/link";
import type { NavItem } from "@/lib/site/data";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader({ name, nav, defaultTheme }: { name: string; nav: NavItem[]; defaultTheme: "system" | "light" | "dark" }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand">{name}</Link>
        <nav aria-label="Primary">
          <ul>
            {nav.map((item) => (<li key={item.id}><Link href={item.href}>{item.label}</Link></li>))}
          </ul>
        </nav>
        <ThemeToggle defaultTheme={defaultTheme} />
      </div>
    </header>
  );
}
