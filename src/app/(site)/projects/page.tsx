import type { Metadata } from "next";
import { loadSiteData } from "@/lib/site/data";
import { ProjectCard } from "../_components/sections";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Projects", alternates: { canonical: "/projects" } };

export default async function ProjectsPage() {
  const { projects, cloudName } = await loadSiteData();
  return (
    <section className="page container-narrow">
      <h1>Projects</h1>
      {projects.length === 0 ? <p className="muted">Nothing published yet.</p> : (
        <ul className="grid">{projects.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} />))}</ul>
      )}
    </section>
  );
}
