import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedAiExperimentBySlug, listPublishedAiExperimentSlugs } from "@/lib/data/public";
import { loadSiteData } from "@/lib/site/data";
import { ogImageUrl } from "@/lib/site/seo";
import { Detail } from "../../_components/detail";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPublishedAiExperimentSlugs()).map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [item, site] = await Promise.all([getPublishedAiExperimentBySlug(slug), loadSiteData()]);
  if (!item) return { title: "Not found", robots: { index: false } };
  const title = item.seo.title || item.title;
  const description = item.seo.description || item.summary;
  const og = ogImageUrl(site.cloudName, item.seo.ogImagePublicId, item.media[0]?.publicId, site.settings?.seo.ogImagePublicId);
  return {
    title, description, alternates: { canonical: `/ai-lab/${slug}` },
    openGraph: { type: "article", title, description, ...(og ? { images: [{ url: og, width: 1200, height: 630 }] } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title, description, ...(og ? { images: [og] } : {}) },
  };
}

export default async function AiExperimentPage({ params }: Props) {
  const { slug } = await params;
  const [item, { cloudName }] = await Promise.all([getPublishedAiExperimentBySlug(slug), loadSiteData()]);
  if (!item) notFound();
  return (
    <Detail
      backHref="/#ai-lab" backLabel="AI Lab" title={item.title} summary={item.summary}
      texts={[{ heading: "About this experiment", text: item.description }]}
      technologies={item.technologies} images={item.media}
      links={[{ label: "Live demo", url: item.demoUrl }, { label: "Repository", url: item.repoUrl }]}
      cloudName={cloudName}
    />
  );
}
