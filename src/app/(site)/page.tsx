import { StoryStage } from "@/components/story/story-stage";
import { getPublishedProjectBySlug } from "@/lib/data/public";
import { loadSiteData, type NavItem } from "@/lib/site/data";
import { jsonLdString, safeHref } from "@/lib/site/safe-url";
import { resolveStory, type ChapterId } from "@/lib/story/config";
import { About, AiLab, Build, Experience, Lunch, Night, Prep, Skills, TimeRail, Wake } from "./_components/story/chapters";

export const revalidate = 3600;

export default async function HomePage() {
  const { profile, projects, skills, experience, aiExperiments, cloudName, settings } = await loadSiteData();
  // The laptop shows features and links, which the list view does not carry. Published records only.
  const details = (await Promise.all(projects.map((p) => getPublishedProjectBySlug(p.slug)))).filter((p) => p !== null);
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
  const story = resolveStory(settings?.story);
  const label = (id: NavItem["id"], fallback: string) => settings?.scene.nodes.find((n) => n.id === id)?.label || fallback;
  const labels = {
    about: label("about", "About"), skills: label("skills", "Skills"), experience: label("experience", "Experience"),
    "ai-lab": label("ai-lab", "AI Lab"), work: label("work", "Selected Work"), contact: label("contact", "Contact"),
  };
  const railLabels: Partial<Record<ChapterId, string>> = labels;

  // Content chapters appear only when something is published for them.
  const hasContent = !!profile || details.length + skills.length + experience.length + aiExperiments.length > 0;
  const present: Array<[ChapterId, boolean]> = [
    ["wake", true],
    ["about", !!profile && (!!profile.bio || !!profile.location)],
    ["skills", skills.length > 0],
    ["experience", experience.length > 0],
    ["break", hasContent],
    ["ai-lab", aiExperiments.length > 0],
    ["prep", hasContent],
    ["work", details.length > 0],
    ["contact", !!profile],
  ];
  const ids = present.filter(([, on]) => on).map(([id]) => id);
  const has = (id: ChapterId) => ids.includes(id);

  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      {hasContent && <StoryStage ids={ids} projectCount={details.length} />}
      {hasContent && <TimeRail entries={ids.map((id) => ({ id, time: story.chapter(id).time, label: railLabels[id] ?? story.chapter(id).title }))} />}
      <Wake text={story.chapter("wake")} siteTitle={story.siteTitle} profile={profile} cloudName={cloudName} hasWork={has("work")} />
      {profile && has("about") && <About text={story.chapter("about")} label={labels.about} profile={profile} />}
      {has("skills") && <Skills text={story.chapter("skills")} label={labels.skills} skills={skills} />}
      {has("experience") && <Experience text={story.chapter("experience")} label={labels.experience} items={experience} />}
      {has("break") && <Lunch text={story.chapter("break")} />}
      {has("ai-lab") && <AiLab text={story.chapter("ai-lab")} label={labels["ai-lab"]} items={aiExperiments} skills={skills} cloudName={cloudName} />}
      {has("prep") && <Prep text={story.chapter("prep")} activities={story.prepActivities} profile={profile} />}
      {has("work") && <Build text={story.chapter("work")} label={labels.work} projects={details} cloudName={cloudName} profile={profile} />}
      {profile && has("contact") && <Night text={story.chapter("contact")} label={labels.contact} profile={profile} closingLine={story.closingLine} />}
    </>
  );
}
