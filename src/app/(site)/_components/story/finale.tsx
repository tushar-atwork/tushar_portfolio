import { SocialIcon } from "@/components/social-icon";
import type { AiExperimentListItem, ExperiencePublic, ProfilePublic, ProjectPublic, SkillPublic } from "@/lib/data/public";
import { formatRange } from "@/lib/site/format";
import { safeHref } from "@/lib/site/safe-url";
import { experienceKey } from "@/lib/site/showcase";
import { CloudImage } from "../cloud-image";
import { ProjectCard } from "../sections";

/** The badge that opens the 3D story. Decorative: everything on it is also in the page. */
export function Opening({ profile, cloudName }: { profile: ProfilePublic; cloudName: string | null }) {
  return (
    <div className="opening" aria-hidden="true">
      <div className="opening-stage">
        <div className="opening-text">
          <p className="act-number">01 · The card</p>
          <p className="act-title">A day in the life.</p>
          <p className="act-line">Drag the card. Click to flip it. Then scroll.</p>
        </div>
        <div className="badge-zoom"><Badge profile={profile} cloudName={cloudName} /></div>
        <p className="opening-hint">Scroll to explore ↓</p>
      </div>
    </div>
  );
}

/** The ID card: it hangs, swings when dragged and turns over when clicked. */
export function Badge({ profile, cloudName }: { profile: ProfilePublic; cloudName: string | null }) {
  return (
        <div className="badge">
          <span className="badge-strap" />
          <div className="badge-card">
            <div className="badge-face">
              <p className="badge-label">Developer · Identity</p>
              {profile.avatar
                ? <CloudImage cloudName={cloudName} publicId={profile.avatar.publicId} alt="" width={480} height={360} sizes="240px" className="badge-photo" />
                : <span className="badge-photo badge-initial">{profile.name.slice(0, 1)}</span>}
              <p className="badge-name">{profile.name}</p>
              <p className="badge-role">{profile.headline}</p>
              <span className="badge-chip" />
            </div>
            <div className="badge-face badge-back">
              <p className="badge-label">Find me</p>
              <ul>{profile.socialLinks.slice(0, 5).map((l) => <li key={l.url}><SocialIcon link={l} />{l.label}</li>)}</ul>
              {profile.location && <p className="badge-role">{profile.location}</p>}
            </div>
          </div>
        </div>
  );
}

/** Where the story ends: a browser window that grows into an ordinary, scrollable portfolio. */
export function Finale({ profile, projects, skills, experience, aiExperiments, cloudName }: {
  profile: ProfilePublic; projects: ProjectPublic[]; skills: SkillPublic[]; experience: ExperiencePublic[]; aiExperiments: AiExperimentListItem[]; cloudName: string | null;
}) {
  const groups = new Map<string, string[]>();
  for (const s of skills) groups.set(s.category, [...(groups.get(s.category) ?? []), s.name]);
  const links = profile.socialLinks.map((l) => ({ ...l, href: safeHref(l.url) })).filter((l) => l.href);
  return (
    <section id="portfolio" className="finale" aria-labelledby="portfolio-h">
      <div className="finale-window">
        <div className="os-title" aria-hidden="true"><i /><i /><i /><span>portfolio</span></div>
        <div className="finale-page">
          <header className="finale-hero">
            <p className="act-number">The day is done · here is the work</p>
            <h2 id="portfolio-h">{profile.name}</h2>
            <p className="hero-headline">{profile.headline}</p>
            {profile.bio && <p className="prose">{profile.bio}</p>}
            <p className="hero-actions">
              <a className="button" href="#contact">Send me a message</a>
              {links.map((l) => <a key={l.href} className="button button-secondary" href={l.href!} rel="noopener noreferrer" target="_blank"><SocialIcon link={l} />{l.label}<span className="sr-only"> (opens in a new tab)</span></a>)}
            </p>
          </header>
          {projects.length > 0 && (
            <>
              <h3 className="finale-h">Selected work</h3>
              <ul className="finale-grid">{projects.map((p) => <ProjectCard key={p.slug} p={p} cloudName={cloudName} />)}</ul>
            </>
          )}
          {groups.size > 0 && (
            <>
              <h3 className="finale-h">Skills</h3>
              <div className="finale-grid">
                {[...groups].map(([category, names]) => (
                  <div key={category} className="finale-block"><h4>{category}</h4><ul className="chips">{names.map((n) => <li key={n}>{n}</li>)}</ul></div>
                ))}
              </div>
            </>
          )}
          {experience.length > 0 && (
            <>
              <h3 className="finale-h">Experience</h3>
              <ol className="timeline">
                {experience.map((e) => (
                  <li key={experienceKey(e)} data-glass={experienceKey(e)}>
                    <h4>{e.role} <span className="muted">· {e.organization}</span></h4>
                    <p className="muted"><time dateTime={e.startDate}>{formatRange(e.startDate, e.endDate, e.current)}</time></p>
                    {e.summary && <p>{e.summary}</p>}
                    <button type="button" className="glass-more">Details<span className="sr-only"> about {e.role}</span></button>
                  </li>
                ))}
              </ol>
            </>
          )}
          {aiExperiments.length > 0 && (
            <>
              <h3 className="finale-h">AI Lab</h3>
              <ul className="finale-grid">{aiExperiments.map((p) => <ProjectCard key={p.slug} p={p} cloudName={cloudName} basePath="/ai-lab" />)}</ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
