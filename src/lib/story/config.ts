/**
 * The day's chapters, in story order. Each id is also the id of its HTML section.
 * Pure data with safe default text; the CMS (Settings.story) can override the text.
 * The defaults describe what the character is doing, never achievements or habits.
 */
export const CHAPTER_IDS = ["wake", "about", "commute", "skills", "experience", "break", "ai-lab", "gym", "prep", "work", "contact"] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

export type Chapter = { id: ChapterId; time: string; title: string; caption: string };

export const CHAPTERS: Record<ChapterId, Chapter> = {
  wake: { id: "wake", time: "06:30", title: "Morning", caption: "From waking up to building the future." },
  about: { id: "about", time: "07:15", title: "Getting ready", caption: "" },
  commute: { id: "commute", time: "08:30", title: "Commute", caption: "Off to the office, earphones in." },
  skills: { id: "skills", time: "09:00", title: "Developer mode", caption: "" },
  experience: { id: "experience", time: "11:00", title: "At work", caption: "" },
  break: { id: "break", time: "13:30", title: "Lunch", caption: "Lunch, away from the screen." },
  "ai-lab": { id: "ai-lab", time: "15:00", title: "Learning and experiments", caption: "Learning projects, separate from work experience." },
  gym: { id: "gym", time: "18:00", title: "Evening", caption: "Bus ride out of the office, then the gym." },
  prep: { id: "prep", time: "20:00", title: "Placement preparation", caption: "Getting ready for placements." },
  work: { id: "work", time: "21:00", title: "Building", caption: "Projects, open on the laptop." },
  contact: { id: "contact", time: "23:00", title: "Night", caption: "Say hello before the lights go out." },
};

export const DEFAULT_SITE_TITLE = "A Day in the Life of Tushar";
export const DEFAULT_CLOSING_LINE = "Every day is another opportunity to learn, build and create something extraordinary.";
export const DEFAULT_PREP_ACTIVITIES = ["Interview preparation", "Coding practice", "Reviewing GitHub and LinkedIn", "Improving this portfolio"];

export type StoryText = {
  siteTitle?: string | undefined;
  closingLine?: string | undefined;
  prepActivities?: string[] | undefined;
  chapters?: Partial<Record<ChapterId, { title?: string | undefined; caption?: string | undefined }>> | undefined;
};

/** Defaults with the CMS overrides on top; blank overrides fall back to the default. */
export function resolveStory(story: StoryText | undefined) {
  return {
    siteTitle: story?.siteTitle || DEFAULT_SITE_TITLE,
    closingLine: story?.closingLine || DEFAULT_CLOSING_LINE,
    prepActivities: story?.prepActivities?.length ? story.prepActivities : DEFAULT_PREP_ACTIVITIES,
    chapter: (id: ChapterId): Chapter => ({
      ...CHAPTERS[id],
      title: story?.chapters?.[id]?.title || CHAPTERS[id].title,
      caption: story?.chapters?.[id]?.caption || CHAPTERS[id].caption,
    }),
  };
}
