import { ResumeButton } from "@/components/resume-button";
import { SocialIcon } from "@/components/social-icon";
import type { ProfilePublic } from "@/lib/data/public";
import { safeHref } from "@/lib/site/safe-url";

/**
 * The first screen when Story Mode is off. Real HTML, rendered on the server;
 * the 3D world is added behind it in the browser.
 */
export function PortfolioHero({ profile, projectTitle, resume }: { profile: ProfilePublic; projectTitle: string | null; resume: string | null }) {
  const intro = profile.identity || profile.bio.split(/(?<=[.!?])\s/)[0] || "";
  const links = profile.socialLinks.map((l) => ({ ...l, href: safeHref(l.url) })).filter((l) => l.href);
  return (
    <section className="pf-hero" aria-labelledby="pf-name">
      <div id="pf-stage" className="pf-stage" aria-hidden="true" />
      <div className="pf-intro">
        <p id="pf-name" className="pf-name" role="heading" aria-level={1}>{profile.name}</p>
        <p className="pf-headline">{profile.headline}</p>
        {intro && <p className="pf-about">{intro}</p>}
        <div className="pf-actions">
          {projectTitle && <a className="button" href="#work" data-pf-explore>Explore projects</a>}
          {resume && <ResumeButton href={resume} />}
        </div>
        {links.length > 0 && (
          <ul className="pf-links">
            {links.map((l) => (
              <li key={l.href}><a href={l.href!} rel="noopener noreferrer" target="_blank"><SocialIcon link={l} />{l.label}<span className="sr-only"> (opens in a new tab)</span></a></li>
            ))}
          </ul>
        )}
      </div>
      {projectTitle && (
        <p className="pf-caption">
          <span>Featured project</span>
          <strong>{projectTitle}</strong>
          <button type="button" data-pf-explore>View project</button>
        </p>
      )}
    </section>
  );
}
