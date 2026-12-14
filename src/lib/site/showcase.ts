import type { ShowcaseItem, StationId } from "@/components/portfolio/types";
import type { AiExperimentListItem, ExperiencePublic, ProfilePublic, ProjectPublic, SkillPublic } from "@/lib/data/public";
import { cloudinaryImageUrl } from "@/lib/media/url";
import { formatRange } from "@/lib/site/format";
import { safeHref } from "@/lib/site/safe-url";

/** The same keys are used by the page's own cards, so a click on one finds its details. */
export const projectKey = (slug: string) => `project:${slug}`;
export const aiKey = (slug: string) => `ai:${slug}`;
export const experienceKey = (e: ExperiencePublic) => `experience:${e.organization}-${e.role}-${e.startDate}`;

const link = (label: string, url: string | undefined | null) => {
  const href = url && safeHref(url);
  return href ? [{ label, href }] : [];
};

/** Everything here comes from the published-only data the page already loaded. */
export function showcaseItems({ show, profile, projects, experience, aiExperiments, skills, cloudName }: {
  show: (station: StationId) => boolean;
  profile: ProfilePublic | null;
  projects: ProjectPublic[];
  experience: ExperiencePublic[];
  aiExperiments: AiExperimentListItem[];
  skills: SkillPublic[];
  cloudName: string | null;
}): ShowcaseItem[] {
  const picture = (publicId: string | undefined) => (publicId && cloudName ? cloudinaryImageUrl(cloudName, publicId, { width: 1280 }) : null);
  const items: ShowcaseItem[] = [];

  if (show("projects")) {
    // The featured project opens the world.
    for (const p of [...projects].sort((a, b) => Number(b.featured) - Number(a.featured))) {
      items.push({
        key: projectKey(p.slug), station: "projects", kicker: p.featured ? "Featured project" : "Project",
        title: p.title, text: p.summary, note: p.features[0] ?? "", tags: p.technologies,
        image: picture(p.screenshots[0]?.publicId),
        links: [{ label: "Full case study", href: `/projects/${p.slug}` }, ...link("Live site", p.liveUrl), ...link("Source code", p.githubUrl)],
      });
    }
  }
  if (show("experience")) {
    for (const e of experience) {
      items.push({
        key: experienceKey(e), station: "experience", kicker: "Experience",
        title: `${e.role} · ${e.organization}`,
        text: e.summary || e.highlights.join(" "),
        note: [formatRange(e.startDate, e.endDate, e.current), e.location].filter(Boolean).join(" · "),
        tags: e.highlights.length > 0 ? e.highlights : [e.organization],
        image: null, links: [],
      });
    }
  }
  if (show("ai-lab")) {
    for (const a of aiExperiments) {
      items.push({
        key: aiKey(a.slug), station: "ai-lab", kicker: "AI Lab",
        title: a.title, text: a.summary, note: "", tags: a.technologies,
        image: picture(a.media[0]?.publicId),
        links: [{ label: "Open experiment", href: `/ai-lab/${a.slug}` }],
      });
    }
  }
  if (show("skills") && skills.length > 0) {
    for (const category of new Set(skills.map((s) => s.category))) {
      const names = skills.filter((s) => s.category === category).map((s) => s.name);
      items.push({ key: `skills:${category}`, station: "skills", kicker: "Skills", title: category, text: names.join(" · "), note: "", tags: names, image: null, links: [] });
    }
  }
  if (show("about") && profile?.bio) {
    items.push({
      key: "about", station: "about", kicker: "About", title: profile.name, text: profile.bio,
      note: profile.location ? `Based in ${profile.location}` : "", tags: [profile.headline].filter(Boolean),
      image: null, links: [],
    });
  }
  return items;
}
