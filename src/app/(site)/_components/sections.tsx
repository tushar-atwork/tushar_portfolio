import Link from "next/link";
import type { AiExperimentListItem, ProjectListItem } from "@/lib/data/public";
import { aiKey, projectKey } from "@/lib/site/showcase";
import { CloudImage } from "./cloud-image";

export function ProjectCard({ p, cloudName, basePath = "/projects", stack }: { p: ProjectListItem | AiExperimentListItem; cloudName: string | null; basePath?: string; stack?: number }) {
  const img = "screenshots" in p ? p.screenshots[0] : p.media[0];
  return (
    <li className="card" style={stack === undefined ? undefined : ({ "--i": stack } as React.CSSProperties)}>
      {img && (
        <CloudImage cloudName={cloudName} publicId={img.publicId} alt={img.alt} {...(img.width ? { width: img.width } : {})} {...(img.height ? { height: img.height } : {})} sizes="(min-width: 960px) 360px, (min-width: 600px) 45vw, 92vw" className="card-img" />
      )}
      <div className="card-body">
        <h3><Link href={`${basePath}/${p.slug}`} data-glass={basePath === "/ai-lab" ? aiKey(p.slug) : projectKey(p.slug)}>{p.title}</Link></h3>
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
