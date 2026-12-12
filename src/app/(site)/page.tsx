import { SiteEffects } from "@/components/effects/site-effects";
import { loadSiteData } from "@/lib/site/data";
import { initials } from "@/lib/universe/field-shapes";
import { jsonLdString, safeHref } from "@/lib/site/safe-url";
import { About, Contact, Experience, Hero, Marquee, ProjectCard, Skills } from "./_components/sections";

export const revalidate = 3600;

export default async function HomePage() {
  const { profile, projects, skills, experience, aiExperiments, cloudName, settings } = await loadSiteData();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const jsonLd = profile && {
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.name,
    jobTitle: profile.headline,
    url: base,
    ...(profile.location ? { homeLocation: { "@type": "Place", name: profile.location } } : {}),
    sameAs: profile.socialLinks.map((l) => safeHref(l.url)).filter(Boolean),
  };
  const aiLabLabel = settings?.scene.nodes.find((n) => n.id === "ai-lab")?.label || "AI Lab";
  const workLabel = settings?.scene.nodes.find((n) => n.id === "work")?.label || "Selected Work";

  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      <SiteEffects monogram={initials(profile?.name ?? "Tushar")} />
      <Hero profile={profile} cloudName={cloudName} hasWork={projects.length > 0} />
      <Marquee names={[...new Set(skills.map((s) => s.name))]} />
      <div className="container-narrow">
        {profile && (profile.bio || profile.location) && <About profile={profile} />}
        {projects.length > 0 && (
          <section id="work" className="section" aria-labelledby="work-h">
            <h2 id="work-h">{workLabel}</h2>
            <ul className="deck">{projects.map((p, i) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} stack={i} />))}</ul>
          </section>
        )}
        {skills.length > 0 && <Skills skills={skills} />}
        {experience.length > 0 && <Experience items={experience} />}
        {aiExperiments.length > 0 && (
          <section id="ai-lab" className="section" aria-labelledby="ailab-h">
            <h2 id="ailab-h">{aiLabLabel}</h2>
            <ul className="grid">{aiExperiments.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} basePath="/ai-lab" />))}</ul>
          </section>
        )}
        {profile && <Contact profile={profile} />}
      </div>
    </>
  );
}
