import type { Metadata } from "next";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import { chatAvailable } from "@/lib/chat/available";
import { loadSiteData } from "@/lib/site/data";
import { ogImageUrl } from "@/lib/site/seo";
import { SiteHeader } from "./_components/site-header";

// Static with on-demand revalidation (the CMS calls revalidatePath) plus an hourly safety net.
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { settings, profile, cloudName } = await loadSiteData();
  const siteTitle = settings?.seo.siteTitle || profile?.name || "Tushar";
  const description = settings?.seo.description || "Portfolio of Tushar.";
  const og = ogImageUrl(cloudName, settings?.seo.ogImagePublicId);
  return {
    title: { default: siteTitle, template: `%s | ${siteTitle}` },
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "website", siteName: siteTitle, title: siteTitle, description, ...(og ? { images: [{ url: og, width: 1200, height: 630 }] } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title: siteTitle, description, ...(og ? { images: [og] } : {}) },
  };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { profile, settings, nav } = await loadSiteData();
  const defaultTheme = settings?.defaultTheme ?? "system";
  // Applies a stored choice (or the site default) before first paint to avoid a flash.
  const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"&&t!=="system")t=${JSON.stringify(defaultTheme)};if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <SiteHeader name={profile?.name ?? "Tushar"} nav={nav} defaultTheme={defaultTheme} />
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <p>© {new Date().getFullYear()} {profile?.name ?? "Tushar"}</p>
      </footer>
      {chatAvailable() && <ChatLauncher mode="site" />}
    </>
  );
}
