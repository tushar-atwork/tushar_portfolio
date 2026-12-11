import type { MetadataRoute } from "next";
import { listPublishedAiExperimentSlugs, listPublishedProjectSlugs } from "@/lib/data/public";

// Published content only: drafts and unpublished items can never appear here.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const [projects, experiments] = await Promise.all([listPublishedProjectSlugs(), listPublishedAiExperimentSlugs()]);
  return [
    { url: base, changeFrequency: "monthly", priority: 1 },
    ...(projects.length ? [{ url: `${base}/projects`, changeFrequency: "monthly" as const, priority: 0.8 }] : []),
    ...projects.map((s) => ({ url: `${base}/projects/${s}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...(experiments.length ? [{ url: `${base}/ai-lab`, changeFrequency: "monthly" as const, priority: 0.8 }] : []),
    ...experiments.map((s) => ({ url: `${base}/ai-lab/${s}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
