import type { Metadata, Viewport } from "next";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import { SoundControls } from "@/components/sound/sound-controls";
import { resolveAssistant } from "@/lib/assistant";
import { chatAvailable } from "@/lib/chat/available";
import { loadSiteData } from "@/lib/site/data";
import { bodyFont, displayFont } from "@/lib/site/fonts";
import { ogImageUrl } from "@/lib/site/seo";
import { resolveSounds } from "@/lib/sound/catalog";
import { SiteHeader } from "./_components/site-header";

// Static with on-demand revalidation (the CMS calls revalidatePath) plus an hourly safety net.
export const revalidate = 3600;

// The public site has one look: dark neon.
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#07041a" };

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
  const { profile, nav, settings, cloudName } = await loadSiteData();
  const assistant = resolveAssistant(settings?.assistant);
  return (
    <div className={`neon ${displayFont.variable} ${bodyFont.variable}`}>
      <SiteHeader name={profile?.name ?? "Tushar"} nav={nav} />
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <p>© {new Date().getFullYear()} {profile?.name ?? "Tushar"}</p>
      </footer>
      <SoundControls sounds={resolveSounds(cloudName, settings?.audio, settings?.live?.disabledSounds)} />
      {assistant.visible && chatAvailable() && <ChatLauncher text={assistant} />}
    </div>
  );
}
