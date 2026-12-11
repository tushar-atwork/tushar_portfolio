import { revalidateContent } from "@/lib/cms/revalidate";
import { createContent } from "@/lib/data/admin";
import { entityOr404, failure, guard, json } from "../_lib";

export const dynamic = "force-dynamic";

/** Create a DRAFT. Status is never accepted from the client. */
export async function POST(request: Request, ctx: { params: Promise<{ entity: string }> }) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const entity = entityOr404((await ctx.params).entity);
  if (entity instanceof Response) return entity;
  const result = await createContent(entity, g.body);
  if (!result.ok) return failure(result);
  revalidateContent(entity, result.slug);
  return json({ ok: true, id: result.id }, 201);
}
