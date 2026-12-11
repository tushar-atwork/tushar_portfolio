import { loadSiteData } from "@/lib/site/data";

export const revalidate = 3600;

/** Immersive route group: no site header or footer; a single <main> per page. */
export default async function UniverseLayout({ children }: { children: React.ReactNode }) {
  const { settings } = await loadSiteData();
  const defaultTheme = settings?.defaultTheme ?? "system";
  const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"&&t!=="system")t=${JSON.stringify(defaultTheme)};if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <main id="main" tabIndex={-1}>{children}</main>
    </>
  );
}
