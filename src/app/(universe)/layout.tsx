import { ThemeScript } from "@/components/theme-script";
import { loadSiteData } from "@/lib/site/data";

export const revalidate = 3600;

/** Immersive route group: no site header or footer; a single <main> per page. */
export default async function UniverseLayout({ children }: { children: React.ReactNode }) {
  const { settings } = await loadSiteData();
  const defaultTheme = settings?.defaultTheme ?? "system";
  return (
    <>
      <ThemeScript fallback={defaultTheme} />
      <main id="main" tabIndex={-1}>{children}</main>
    </>
  );
}
