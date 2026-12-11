import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedProjectBySlug, listPublishedProjectSlugs } from "@/lib/data/public";
import { loadSiteData } from "@/lib/site/data";
import { ogImageUrl } from "@/lib/site/seo";
import { Detail } from "../../_components/detail";

export const revalidate = 3600;
// Unknown slugs render on demand (and 404 when not published); published ones are prebuilt.
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listPublishedProjectSlugs()).map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [project, site] = await Promise.all([getPublishedProjectBySlug(slug), loadSiteData()]);
  if (!project) return { title: "Not found", robots: { index: false } };
  const title = project.seo.title || project.title;
  const description = project.seo.description || project.summary;
  const og = ogImageUrl(site.cloudName, project.seo.ogImagePublicId, project.screenshots[0]?.publicId, site.settings?.seo.ogImagePublicId);
  return {
    title, description, alternates: { canonical: `/projects/${slug}` },
    openGraph: { type: "article", title, description, ...(og ? { images: [{ url: og, width: 1200, height: 630 }] } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title, description, ...(og ? { images: [og] } : {}) },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const [project, { cloudName }] = await Promise.all([getPublishedProjectBySlug(slug), loadSiteData()]);
  if (!project) notFound();
  return (
    <Detail
      backHref="/#work" backLabel="All projects" title={project.title} summary={project.summary}
      texts={[
        { heading: "The problem", text: project.problem },
        { heading: "The solution", text: project.solution },
        { heading: "My contribution", text: project.myContribution },
        { heading: "Architecture", text: project.architectureOverview },
      ]}
      features={project.features} technologies={project.technologies} images={project.screenshots}
      links={[{ label: "Live site", url: project.liveUrl }, { label: "Source code", url: project.githubUrl }]}
      cloudName={cloudName}
    />
  );
}
