import type { Metadata } from "next";
import { loadSiteData } from "@/lib/site/data";
import { ProjectCard } from "../_components/sections";

export const revalidate = 3600;
export const metadata: Metadata = { title: "AI Lab", alternates: { canonical: "/ai-lab" } };

export default async function AiLabPage() {
  const { aiExperiments, cloudName } = await loadSiteData();
  return (
    <section className="page container-narrow">
      <h1>AI Lab</h1>
      {aiExperiments.length === 0 ? <p className="muted">Nothing published yet.</p> : (
        <ul className="grid">{aiExperiments.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} basePath="/ai-lab" />))}</ul>
      )}
    </section>
  );
}
