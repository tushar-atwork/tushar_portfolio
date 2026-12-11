import "server-only";
import { revalidatePath } from "next/cache";
import { captureException } from "../monitoring.ts";
import type { EntityKey } from "./entities.ts";

/**
 * On-demand cache invalidation after a content change. Public routes arrive in
 * Phase 6; revalidating a path that does not exist yet is harmless. A failure
 * here must never fail an already-committed write, so it is reported only.
 */
const PATHS: Record<EntityKey | "profile" | "settings", Array<[string, ("page" | "layout")?]>> = {
  projects: [["/"], ["/projects"], ["/projects/[slug]", "page"], ["/sitemap.xml"]],
  "ai-lab": [["/"], ["/ai-lab"], ["/ai-lab/[slug]", "page"], ["/sitemap.xml"]],
  skills: [["/"]],
  experience: [["/"]],
  notes: [], // chatbot-only; read per request, nothing cached
  profile: [["/", "layout"]],
  settings: [["/", "layout"]],
};

const BASE: Partial<Record<EntityKey, string>> = { projects: "/projects", "ai-lab": "/ai-lab" };
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Also pass the record's slug: Next caches a 404 for a not-yet-published slug,
 * so the concrete URL must be invalidated explicitly, not only the route pattern.
 */
export function revalidateContent(entity: EntityKey | "profile" | "settings", slug?: string): void {
  const paths = [...PATHS[entity]];
  const base = entity === "projects" || entity === "ai-lab" ? BASE[entity] : undefined;
  if (base && slug && SAFE_SLUG.test(slug)) paths.push([`${base}/${slug}`]);
  for (const [path, type] of paths) {
    try {
      if (type) revalidatePath(path, type);
      else revalidatePath(path);
    } catch (error) {
      captureException(error, { area: "cms-revalidate", entity, path });
    }
  }
}
