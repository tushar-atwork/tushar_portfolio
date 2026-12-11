import "server-only";
import { parseEnvSubset } from "../env.ts";

/** Builds URLs under the private admin path. Server-side only; never hard-code the path. */
export function adminHref(sub = ""): string {
  const { ADMIN_PATH } = parseEnvSubset(["ADMIN_PATH"], process.env);
  const clean = sub === "" || sub === "/" ? "" : sub.startsWith("/") ? sub : `/${sub}`;
  return `/${ADMIN_PATH}${clean}`;
}