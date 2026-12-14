import { IntroPlayer } from "@/components/story/intro-player";
import { RightNow } from "@/components/story/right-now";
import { StoryStage } from "@/components/story/story-stage";
import { resolveDisplay } from "@/lib/assistant";
import { resumeHref } from "@/lib/data/private-docs";
import { getPublishedProjectBySlug } from "@/lib/data/public";
import { DEFAULT_INTRO_TEXT } from "@/lib/intro";
import { DEFAULT_ROUTINE } from "@/lib/routine";
import { loadSiteData, type NavItem } from "@/lib/site/data";
import { jsonLdString, safeHref } from "@/lib/site/safe-url";
import { showcaseItems } from "@/lib/site/showcase";
import { resolveSounds } from "@/lib/sound/catalog";
import { resolveStory, type ChapterId } from "@/lib/story/config";
import { Finale, Opening } from "./_components/story/finale";
import { PortfolioHero } from "./_components/story/portfolio-hero";
import { About, AiLab, Build, Experience, Lunch, Night, Prep, Skills, Wake } from "./_components/story/chapters";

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
  const live = settings?.live;
  const routine = {
    timezone: live?.timezone ?? DEFAULT_ROUTINE.timezone,
    gymStartHour: live?.gymStartHour ?? DEFAULT_ROUTINE.gymStartHour,
    gymEndHour: live?.gymEndHour ?? DEFAULT_ROUTINE.gymEndHour,
  };
  const introSrc = resolveSounds(cloudName, settings?.audio, live?.disabledSounds).intro;
  const label = (id: NavItem["id"], fallback: string) => settings?.scene.nodes.find((n) => n.id === id)?.label || fallback;
  const labels = {
    about: label("about", "About"), skills: label("skills", "Skills"), experience: label("experience", "Experience"),
    "ai-lab": label("ai-lab", "AI Lab"), work: label("work", "Selected Work"), contact: label("contact", "Contact"),
  };

  // Content chapters appear only when something is published for them.
  const hasContent = !!profile || details.length + skills.length + experience.length + aiExperiments.length > 0;
  const present: Array<[ChapterId, boolean]> = [
    ["wake", true],
    ["about", !!profile && (!!profile.bio || !!profile.location)],
    ["commute", hasContent],
    ["skills", skills.length > 0],
    ["experience", experience.length > 0],
    ["break", hasContent],
    ["ai-lab", aiExperiments.length > 0],
    ["gym", hasContent],
    ["prep", hasContent],
    ["work", details.length > 0],
    ["contact", !!profile],
  ];
  const display = resolveDisplay(settings?.display);
  const ids = present.filter(([id, on]) => on && !display.hiddenChapters.includes(id)).map(([id]) => id);
  const resume = await resumeHref();
  const has = (id: ChapterId) => ids.includes(id);

  // The 3D world and the glass cards: published records only, and only for sections that are shown.
  const items = showcaseItems({
    show: (station) => has(station === "projects" ? "work" : station),
    profile, projects: details, experience, aiExperiments, skills, cloudName,
  });
  const first = items[0]?.station === "projects" ? items[0].title : null;

  // What the desk screen shows: published content only.
  const screen = {
    name: profile?.name ?? "Tushar",
    headline: profile?.headline ?? "",
    skills: [...new Set(skills.map((s) => s.category))].map((category) => ({ category, names: skills.filter((s) => s.category === category).map((s) => s.name) })),
    projects: details.map(({ slug, title, summary, technologies }) => ({ slug, title, summary, technologies })),
  };

  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      {hasContent && <StoryStage ids={ids} projectCount={details.length} screen={screen} display={display} items={items} />}
      {profile && display.opening && <Opening profile={profile} cloudName={cloudName} />}
      {profile && <PortfolioHero profile={profile} projectTitle={first} resume={resume} />}
      <Wake text={story.chapter("wake")} siteTitle={story.siteTitle} profile={profile} cloudName={cloudName} hasWork={has("work")} resume={resume}
        extra={<>
          <RightNow config={routine} />
          {introSrc && <IntroPlayer text={live?.introText || DEFAULT_INTRO_TEXT} src={introSrc} />}
        </>} />
      {profile && has("about") && <About text={story.chapter("about")} label={labels.about} profile={profile} />}
      {has("commute") && <Lunch text={story.chapter("commute")} />}
      {has("skills") && <Skills closeUp={display.deskScreen} text={story.chapter("skills")} label={labels.skills} skills={skills} />}
      {has("experience") && <Experience text={story.chapter("experience")} label={labels.experience} items={experience} />}
      {has("break") && <Lunch text={story.chapter("break")} />}
      {has("ai-lab") && <AiLab text={story.chapter("ai-lab")} label={labels["ai-lab"]} items={aiExperiments} skills={skills} cloudName={cloudName} />}
      {has("gym") && <Lunch text={story.chapter("gym")} />}
      {has("prep") && <Prep text={story.chapter("prep")} activities={story.prepActivities} profile={profile} />}
      {has("work") && <Build text={story.chapter("work")} label={labels.work} projects={details} cloudName={cloudName} profile={profile} />}
      {profile && has("contact") && <Night text={story.chapter("contact")} label={labels.contact} profile={profile} closingLine={story.closingLine} resume={resume} cloudName={cloudName} />}
      {profile && display.finale && <Finale profile={profile} projects={details} skills={skills} experience={experience} aiExperiments={aiExperiments} cloudName={cloudName} />}
    </>
  );
}
