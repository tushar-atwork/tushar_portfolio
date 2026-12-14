import "server-only";
import { cache } from "react";
import {
  getPublicSettings, getPublishedProfile, listPublishedAiExperiments, listPublishedExperience,
  listPublishedProjects, listPublishedSkills,
} from "../data/public.ts";
import { getCloudName } from "../media/cloudinary.ts";
import type {
  AiExperimentListItem, ExperiencePublic, ProfilePublic, ProjectListItem, SettingsPublic, SkillPublic,
} from "../data/public.ts";

/**
 * Everything the public pages need, from the PUBLISHED-ONLY data layer, memoised
 * per request so the layout and the page share one set of queries.
 */
export type NavItem = { id: "about" | "work" | "skills" | "experience" | "ai-lab" | "contact"; label: string; href: string };

export type SiteData = {
  profile: ProfilePublic | null;
  settings: SettingsPublic | null;
  projects: ProjectListItem[];
  skills: SkillPublic[];
  experience: ExperiencePublic[];
  aiExperiments: AiExperimentListItem[];
  cloudName: string | null;
  nav: NavItem[];
};

const DEFAULT_LABELS: Record<NavItem["id"], string> = {
  about: "About", work: "Selected Work", skills: "Skills", experience: "Experience", "ai-lab": "AI Lab", contact: "Contact",
};

export const loadSiteData = cache(async (): Promise<SiteData> => {
  const [profile, settings, projects, skills, experience, aiExperiments] = await Promise.all([
    getPublishedProfile(),
    getPublicSettings(),
    listPublishedProjects({ pageSize: 50 }),
    listPublishedSkills(),
    listPublishedExperience(),
    listPublishedAiExperiments({ pageSize: 50 }),
  ]);

  const labelFor = (id: NavItem["id"]) => settings?.scene.nodes.find((n) => n.id === id)?.label || DEFAULT_LABELS[id];
  const hidden: readonly string[] = settings?.display?.hiddenChapters ?? [];
  const visible: Array<[NavItem["id"], boolean]> = [
    ["about", !!profile && (!!profile.bio || !!profile.location)],
    ["skills", skills.length > 0],
    ["experience", experience.length > 0],
    ["ai-lab", aiExperiments.items.length > 0],
    ["work", projects.items.length > 0],
    ["contact", !!profile],
  ];
  return {
    profile, settings,
    projects: projects.items, skills, experience, aiExperiments: aiExperiments.items,
    cloudName: getCloudName(),
    nav: visible.filter(([id, on]) => on && !hidden.includes(id)).map(([id]) => ({ id, label: labelFor(id), href: `/#${id}` })),
  };
});
