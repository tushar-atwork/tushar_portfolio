import { revalidateContent } from "@/lib/cms/revalidate";
import { deleteContent, updateContent } from "@/lib/data/admin";
import { entityOr404, failure, guard, json } from "../../_lib";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ entity: string; id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const { entity: raw, id } = await ctx.params;
  const entity = entityOr404(raw);
  if (entity instanceof Response) return entity;
  const result = await updateContent(entity, id, g.body);
  if (!result.ok) return failure(result);
  revalidateContent(entity, result.slug);
  return json({ ok: true });
}

/** Only drafts can be deleted; published content must be unpublished first. */
export async function DELETE(request: Request, ctx: Ctx) {
  const g = await guard(request, false);
  if (!g.ok) return g.response;
  const { entity: raw, id } = await ctx.params;
  const entity = entityOr404(raw);
  if (entity instanceof Response) return entity;
  const result = await deleteContent(entity, id);
  if (!result.ok) return failure(result);
  revalidateContent(entity, result.slug);
  return json({ ok: true });
}
