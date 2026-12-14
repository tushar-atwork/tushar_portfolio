import "server-only";
import {
  getPublishedProfile, getPublishedProjectBySlug, listApprovedAiNotes, listPublishedAiExperiments, listPublishedExperience,
  listPublishedProjects, listPublishedSkills,
} from "../data/public.ts";

/**
 * Builds the chatbot's knowledge from the PUBLIC data layer only (published
 * content and notes approved for chat). Drafts, admin notes and contact messages
 * are not reachable from here by construction. Output is length-capped.
 */
const MAX_CHARS = 14_000;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function buildKnowledge(): Promise<string> {
  const [profile, projects, skills, experience, lab, notes] = await Promise.all([
    getPublishedProfile(), listPublishedProjects({ pageSize: 50 }), listPublishedSkills(), listPublishedExperience(),
    listPublishedAiExperiments({ pageSize: 50 }), listApprovedAiNotes({ limit: 10 }),
  ]);
  const parts: string[] = [];
  if (profile) {
    parts.push(`PROFILE: ${profile.name}${profile.headline ? ` - ${profile.headline}` : ""}${profile.location ? `. Based in ${profile.location}` : ""}. ${clip(profile.bio, 1500)}`);
  }
  const details = await Promise.all(projects.items.map((p) => getPublishedProjectBySlug(p.slug)));
  const links = [
    ...(profile?.socialLinks ?? []).map((l) => `- ${l.label}: ${l.url}`),
    ...details.flatMap((p) => (p ? [p.githubUrl && `- ${p.title} source code: ${p.githubUrl}`, p.liveUrl && `- ${p.title} live site: ${p.liveUrl}`] : [])).filter(Boolean),
  ];
  // Early in the text, so a long portfolio never pushes the links past the length cap.
  if (links.length) parts.push("LINKS:\n" + links.join("\n"));
  if (projects.items.length) {
    parts.push("PROJECTS:\n" + projects.items.map((p) => `- ${p.title}: ${clip(p.summary, 300)} [${p.technologies.join(", ")}]`).join("\n"));
  }
  if (lab.items.length) {
    parts.push("AI LAB:\n" + lab.items.map((p) => `- ${p.title}: ${clip(p.summary, 300)}`).join("\n"));
  }
  if (skills.length) {
    const byCat = new Map<string, string[]>();
    for (const k of skills) byCat.set(k.category, [...(byCat.get(k.category) ?? []), k.name]);
    parts.push("SKILLS:\n" + [...byCat].map(([c, names]) => `- ${c}: ${names.join(", ")}`).join("\n"));
  }
  if (experience.length) {
    parts.push("EXPERIENCE:\n" + experience.map((e) => `- ${e.role} at ${e.organization} (${e.startDate} to ${e.current || !e.endDate ? "present" : e.endDate}): ${clip(e.summary, 300)}`).join("\n"));
  }
  if (notes.length) {
    parts.push("NOTES:\n" + notes.map((n) => `- ${n.title}: ${clip(n.content, 600)}`).join("\n"));
  }
  return clip(parts.join("\n\n"), MAX_CHARS) || "(no published content yet)";
}

export async function searchNotes(query: string): Promise<Array<{ title: string; content: string }>> {
  const notes = await listApprovedAiNotes({ query, limit: 5 });
  return notes.map((n) => ({ title: n.title, content: clip(n.content, 800) }));
}
