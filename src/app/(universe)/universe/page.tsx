import type { Metadata } from "next";
import { chatAvailable } from "@/lib/chat/available";
import { UniverseShell } from "@/components/universe/universe-shell";
import { NODE_IDS, resolveNodes, sceneConfig, type NodeId } from "@/lib/universe/nodes";
import { loadSiteData } from "@/lib/site/data";
import { About, Contact, Experience, ProjectCard, Skills } from "../../(site)/_components/sections";

export const revalidate = 3600;

// A second view of the same content: not indexed (the classic site is canonical) but crawlable.
export const metadata: Metadata = {
  title: "Digital Universe",
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

export default async function UniversePage() {
  const { profile, settings, projects, skills, experience, aiExperiments, cloudName } = await loadSiteData();

  const available = new Set<NodeId>();
  if (profile && (profile.bio || profile.location)) available.add("about");
  if (projects.length) available.add("work");
  if (skills.length) available.add("skills");
  if (experience.length) available.add("experience");
  if (aiExperiments.length) available.add("ai-lab");
  if (profile) available.add("contact");

  const nodes = resolveNodes(settings?.scene.nodes, available);
  const shown = new Set(nodes.map((n) => n.id));
  // Same server-rendered components as the 2D site, so both views always show the same content.
  const panels: Partial<Record<NodeId, React.ReactNode>> = {
    about: profile && <About profile={profile} />,
    work: <ul className="grid">{projects.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} />))}</ul>,
    skills: <Skills skills={skills} />,
    experience: <Experience items={experience} />,
    "ai-lab": <ul className="grid">{aiExperiments.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} basePath="/ai-lab" />))}</ul>,
    contact: profile && <Contact profile={profile} />,
  };
  const visiblePanels = Object.fromEntries(NODE_IDS.filter((id) => shown.has(id)).map((id) => [id, panels[id]])) as Partial<Record<NodeId, React.ReactNode>>;

  return (
    <UniverseShell
      name={profile?.name ?? "Tushar"}
      headline={profile?.headline ?? "Portfolio coming soon."}
      nodes={nodes}
      panels={visiblePanels}
      config={sceneConfig(settings?.scene)}
      defaultTheme={settings?.defaultTheme ?? "system"}
      chat={chatAvailable()}
    />
  );
}
