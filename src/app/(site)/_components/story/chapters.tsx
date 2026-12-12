import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { ProjectLaptop } from "@/components/story/project-laptop";
import type { AiExperimentListItem, ExperiencePublic, ProfilePublic, ProjectPublic, SkillPublic } from "@/lib/data/public";
import { formatRange } from "@/lib/site/format";
import { RESUME_PATH } from "@/lib/site/resume";
import { safeHref } from "@/lib/site/safe-url";
import type { Chapter as ChapterText, ChapterId } from "@/lib/story/config";
import { CloudImage } from "../cloud-image";
import { ProjectCard } from "../sections";

/** How long each chapter stays on screen while the 3D story plays (ignored in the 2D view). */
const HEIGHTS: Record<ChapterId, string> = {
  wake: "150svh", about: "130svh", skills: "150svh", experience: "130svh", break: "100svh",
  "ai-lab": "150svh", prep: "130svh", work: "180svh", contact: "170svh",
};

const height = (id: ChapterId) => ({ "--chapter-h": HEIGHTS[id] }) as React.CSSProperties;

function Chapter({ text, heading, children }: { text: ChapterText; heading?: string | undefined; children?: React.ReactNode }) {
  return (
    <section id={text.id} className="chapter" aria-labelledby={`${text.id}-h`} style={height(text.id)}>
      <div className="chapter-inner">
        <p className="kicker"><time>{text.time}</time>{heading && heading !== text.title ? ` · ${text.title}` : ""}</p>
        <h2 id={`${text.id}-h`}>{heading ?? text.title}</h2>
        {text.caption && <p className="caption">{text.caption}</p>}
        {children}
      </div>
    </section>
  );
}

const resumeLink = RESUME_PATH && (
  <a className="button button-secondary" href={RESUME_PATH} download="Tushar-Kumar-Resume.pdf">Download resume</a>
);

function SocialLinks({ profile }: { profile: ProfilePublic | null }) {
  const links = (profile?.socialLinks ?? []).map((l) => ({ label: l.label, href: safeHref(l.url) })).filter((l) => l.href);
  if (links.length === 0) return null;
  return (
    <ul className="link-list">
      {links.map((l) => (<li key={l.href}><a href={l.href!} rel="noopener noreferrer" target="_blank">{l.label}<span className="sr-only"> (opens in a new tab)</span></a></li>))}
    </ul>
  );
}

export function Wake({ text, siteTitle, profile, cloudName, hasWork }: { text: ChapterText; siteTitle: string; profile: ProfilePublic | null; cloudName: string | null; hasWork: boolean }) {
  return (
    <section id="wake" className="chapter hero" aria-labelledby="hero-title" style={height("wake")}>
      <div className="chapter-inner">
        {profile?.avatar && (
          <CloudImage cloudName={cloudName} publicId={profile.avatar.publicId} alt={profile.avatar.alt} width={320} height={320} sizes="96px" priority className="avatar" />
        )}
        {profile && <p className="kicker"><time>{text.time}</time> · {siteTitle}</p>}
        <h1 id="hero-title">{profile?.name ?? "Tushar"}</h1>
        {profile ? (
          <>
            <p className="hero-headline">{profile.headline}</p>
            {profile.identity && <p className="hero-identity">{profile.identity}</p>}
            {text.caption && <p className="caption">{text.caption}</p>}
            <p className="hero-actions">
              {hasWork && <a className="button" href="#work">View selected work</a>}
              <a className="button button-secondary" href="#contact">Get in touch</a>
              {resumeLink}
            </p>
          </>
        ) : (
          <p className="muted">Portfolio coming soon.</p>
        )}
      </div>
    </section>
  );
}

export function About({ text, label, profile }: { text: ChapterText; label: string; profile: ProfilePublic }) {
  return (
    <Chapter text={text} heading={label}>
      {profile.bio && <p className="prose">{profile.bio}</p>}
      {profile.location && <p className="muted">Based in {profile.location}</p>}
    </Chapter>
  );
}

export function Skills({ text, label, skills }: { text: ChapterText; label: string; skills: SkillPublic[] }) {
  const groups = new Map<string, SkillPublic[]>();
  for (const s of skills) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);
  return (
    <Chapter text={text} heading={label}>
      <div className="skill-groups">
        {[...groups].map(([category, items]) => (
          <div key={category}>
            <h3>{category}</h3>
            <ul className="chips">
              {items.map((s) => (<li key={s.name}>{s.name}{s.level ? <span className="sr-only"> (level {s.level} of 5)</span> : null}</li>))}
            </ul>
          </div>
        ))}
      </div>
    </Chapter>
  );
}

export function Experience({ text, label, items }: { text: ChapterText; label: string; items: ExperiencePublic[] }) {
  return (
    <Chapter text={text} heading={label}>
      <ol className="timeline">
        {items.map((e) => (
          <li key={`${e.organization}-${e.role}-${e.startDate}`}>
            <h3>{e.role} <span className="muted">· {e.organization}</span></h3>
            <p className="muted"><time dateTime={e.startDate}>{formatRange(e.startDate, e.endDate, e.current)}</time>{e.location ? ` · ${e.location}` : ""}</p>
            {e.summary && <p>{e.summary}</p>}
            {e.highlights.length > 0 && <ul>{e.highlights.map((h) => (<li key={h}>{h}</li>))}</ul>}
          </li>
        ))}
      </ol>
    </Chapter>
  );
}

export function Lunch({ text }: { text: ChapterText }) {
  return <Chapter text={text} />;
}

export function AiLab({ text, label, items, skills, cloudName }: { text: ChapterText; label: string; items: AiExperimentListItem[]; skills: SkillPublic[]; cloudName: string | null }) {
  const ai = skills.filter((s) => s.category.toLowerCase() === "ai");
  return (
    <Chapter text={text} heading={label}>
      {ai.length > 0 && <ul className="chips" aria-label="AI topics">{ai.map((s) => (<li key={s.name}>{s.name}</li>))}</ul>}
      <ul className="compact-cards">{items.map((p) => (<ProjectCard key={p.slug} p={p} cloudName={cloudName} basePath="/ai-lab" />))}</ul>
    </Chapter>
  );
}

export function Prep({ text, activities, profile }: { text: ChapterText; activities: string[]; profile: ProfilePublic | null }) {
  return (
    <Chapter text={text}>
      <ul className="activities">{activities.map((a) => (<li key={a}>{a}</li>))}</ul>
      <SocialLinks profile={profile} />
    </Chapter>
  );
}

export function Build({ text, label, projects, cloudName, profile }: { text: ChapterText; label: string; projects: ProjectPublic[]; cloudName: string | null; profile: ProfilePublic | null }) {
  return (
    <Chapter text={text} heading={label}>
      <ProjectLaptop
        names={projects.map((p) => p.title)}
        panels={projects.map((p) => {
          const img = p.screenshots[0];
          const live = p.liveUrl && safeHref(p.liveUrl);
          const code = p.githubUrl && safeHref(p.githubUrl);
          return (
            <article key={p.slug}>
              {img && <CloudImage cloudName={cloudName} publicId={img.publicId} alt={img.alt} {...(img.width ? { width: img.width } : {})} {...(img.height ? { height: img.height } : {})} sizes="(min-width: 960px) 420px, 92vw" className="card-img" />}
              <h3><Link href={`/projects/${p.slug}`}>{p.title}</Link></h3>
              <p>{p.summary}</p>
              {p.features.length > 0 && <ul>{p.features.map((f) => (<li key={f}>{f}</li>))}</ul>}
              {p.technologies.length > 0 && <ul className="chips" aria-label="Technologies">{p.technologies.map((t) => (<li key={t}>{t}</li>))}</ul>}
              {(live || code) && (
                <p className="laptop-links">
                  {live && <a href={live} rel="noopener noreferrer" target="_blank">Live site<span className="sr-only"> for {p.title} (opens in a new tab)</span></a>}
                  {code && <a href={code} rel="noopener noreferrer" target="_blank">Source code<span className="sr-only"> for {p.title} (opens in a new tab)</span></a>}
                </p>
              )}
            </article>
          );
        })}
      />
      <SocialLinks profile={profile} />
    </Chapter>
  );
}

export function Night({ text, label, profile, closingLine }: { text: ChapterText; label: string; profile: ProfilePublic; closingLine: string }) {
  return (
    <Chapter text={text} heading={label}>
      <SocialLinks profile={profile} />
      <ContactForm />
      {resumeLink && <p>{resumeLink}</p>}
      <p className="closing">{closingLine}</p>
    </Chapter>
  );
}

export function TimeRail({ entries }: { entries: Array<{ id: ChapterId; time: string; label: string }> }) {
  return (
    <nav className="time-rail" aria-label="Chapters of the day">
      <ol>
        {entries.map((e) => (
          <li key={e.id}><a href={`#${e.id}`}><time>{e.time}</time><span className="rail-label">{e.label}</span></a></li>
        ))}
      </ol>
    </nav>
  );
}
