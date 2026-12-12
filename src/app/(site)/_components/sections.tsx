import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { SkillOrbit } from "@/components/effects/skill-orbit";
import type { AiExperimentListItem, ExperiencePublic, ProfilePublic, ProjectListItem, SkillPublic } from "@/lib/data/public";
import { RESUME_PATH } from "@/lib/site/resume";
import { formatRange } from "@/lib/site/format";
import { safeHref } from "@/lib/site/safe-url";
import { CloudImage } from "./cloud-image";

export function ProjectCard({ p, cloudName, basePath = "/projects", stack }: { p: ProjectListItem | AiExperimentListItem; cloudName: string | null; basePath?: string; stack?: number }) {
  const img = "screenshots" in p ? p.screenshots[0] : p.media[0];
  return (
    <li className="card" style={stack === undefined ? undefined : ({ "--i": stack } as React.CSSProperties)}>
      {img && (
        <CloudImage cloudName={cloudName} publicId={img.publicId} alt={img.alt} {...(img.width ? { width: img.width } : {})} {...(img.height ? { height: img.height } : {})} sizes="(min-width: 960px) 360px, (min-width: 600px) 45vw, 92vw" className="card-img" />
      )}
      <div className="card-body">
        <h3><Link href={`${basePath}/${p.slug}`}>{p.title}</Link></h3>
        <p>{p.summary}</p>
        {p.technologies.length > 0 && (
          <ul className="chips" aria-label="Technologies">
            {p.technologies.slice(0, 6).map((t) => (<li key={t}>{t}</li>))}
          </ul>
        )}
      </div>
    </li>
  );
}

export function Hero({ profile, cloudName, hasWork }: { profile: ProfilePublic | null; cloudName: string | null; hasWork: boolean }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-inner">
        {profile?.avatar && (
          <CloudImage cloudName={cloudName} publicId={profile.avatar.publicId} alt={profile.avatar.alt} width={320} height={320} sizes="96px" priority className="avatar" />
        )}
        <h1 id="hero-title">{profile?.name ?? "Tushar"}</h1>
        {profile ? (
          <>
            <p className="hero-headline">{profile.headline}</p>
            {profile.identity && <p className="hero-identity">{profile.identity}</p>}
            <p className="hero-actions">
              {hasWork && <a className="button" href="#work">View selected work</a>}
              <a className="button button-secondary" href="#contact">Get in touch</a>
              {RESUME_PATH && <a className="button button-secondary" href={RESUME_PATH} download="Tushar-Kumar-Resume.pdf">Download resume</a>}
            </p>
          </>
        ) : (
          <p className="muted">Portfolio coming soon.</p>
        )}
      </div>
    </section>
  );
}

/** A banner of technology names sliding past. Decorative: the Skills section lists them properly. */
export function Marquee({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map((copy) => (<ul key={copy}>{names.map((n) => (<li key={n}>{n}</li>))}</ul>))}
      </div>
    </div>
  );
}

export function About({ profile }: { profile: ProfilePublic }) {
  return (
    <section id="about" className="section" aria-labelledby="about-h">
      <h2 id="about-h">About</h2>
      {profile.bio && <p className="prose">{profile.bio}</p>}
      {profile.location && <p className="muted">Based in {profile.location}</p>}
      {RESUME_PATH && <p><a href={RESUME_PATH} download="Tushar-Kumar-Resume.pdf">Download resume (PDF)</a></p>}
    </section>
  );
}

export function Skills({ skills }: { skills: SkillPublic[] }) {
  const groups = new Map<string, SkillPublic[]>();
  for (const s of skills) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);
  return (
    <section id="skills" className="section" aria-labelledby="skills-h">
      <h2 id="skills-h">Skills</h2>
      <SkillOrbit names={[...new Set(skills.map((k) => k.name))]} />
      <div className="skill-groups">
        {[...groups].map(([category, items]) => (
          <div key={category}>
            <h3>{category}</h3>
            <ul className="chips">
              {items.map((s) => (
                <li key={s.name}>
                  {s.name}
                  {s.level ? <span className="sr-only"> (level {s.level} of 5)</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Experience({ items }: { items: ExperiencePublic[] }) {
  return (
    <section id="experience" className="section" aria-labelledby="exp-h">
      <h2 id="exp-h">Experience</h2>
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
    </section>
  );
}

export function Contact({ profile }: { profile: ProfilePublic }) {
  const links = profile.socialLinks.map((l) => ({ ...l, href: safeHref(l.url) })).filter((l) => l.href);
  return (
    <section id="contact" className="section" aria-labelledby="contact-h">
      <h2 id="contact-h">Contact</h2>
      {links.length > 0 && (
        <ul className="link-list">
          {links.map((l) => (<li key={l.href}><a href={l.href!} rel="noopener noreferrer" target="_blank">{l.label}<span className="sr-only"> (opens in a new tab)</span></a></li>))}
        </ul>
      )}
      <ContactForm />
    </section>
  );
}
