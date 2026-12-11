import Link from "next/link";
import { safeHref } from "@/lib/site/safe-url";
import { CloudImage } from "./cloud-image";

type Img = { publicId: string; alt: string; caption?: string | undefined; width?: number | undefined; height?: number | undefined };
type Props = {
  backHref: string;
  backLabel: string;
  title: string;
  summary: string;
  texts: Array<{ heading: string; text: string }>;
  features?: string[];
  technologies: string[];
  images: Img[];
  links: Array<{ label: string; url: string | undefined }>;
  cloudName: string | null;
};

/** Shared layout for a project or an AI Lab experiment. Text is plain (React-escaped), links are re-validated. */
export function Detail(p: Props) {
  const links = p.links.map((l) => ({ label: l.label, href: safeHref(l.url) })).filter((l) => l.href);
  return (
    <article className="page container-narrow">
      <p><Link href={p.backHref}>← {p.backLabel}</Link></p>
      <h1>{p.title}</h1>
      <p className="lead">{p.summary}</p>
      {links.length > 0 && (
        <ul className="link-list">
          {links.map((l) => (<li key={l.label}><a className="button" href={l.href!} rel="noopener noreferrer" target="_blank">{l.label}<span className="sr-only"> (opens in a new tab)</span></a></li>))}
        </ul>
      )}
      {p.technologies.length > 0 && (
        <ul className="chips" aria-label="Technologies">{p.technologies.map((t) => (<li key={t}>{t}</li>))}</ul>
      )}
      {p.images.length > 0 && (
        <div className="gallery">
          {p.images.map((img, i) => (
            <figure key={img.publicId}>
              <CloudImage cloudName={p.cloudName} publicId={img.publicId} alt={img.alt} {...(img.width ? { width: img.width } : {})} {...(img.height ? { height: img.height } : {})} sizes="(min-width: 960px) 880px, 94vw" priority={i === 0} />
              {img.caption && <figcaption className="muted">{img.caption}</figcaption>}
            </figure>
          ))}
        </div>
      )}
      {p.texts.filter((t) => t.text).map((t) => (
        <section key={t.heading} className="section">
          <h2>{t.heading}</h2>
          <p className="prose">{t.text}</p>
        </section>
      ))}
      {p.features && p.features.length > 0 && (
        <section className="section"><h2>Features</h2><ul>{p.features.map((f) => (<li key={f}>{f}</li>))}</ul></section>
      )}
    </article>
  );
}
