import { z } from "zod";
import { revalidateContent } from "@/lib/cms/revalidate";
import { setContentStatus } from "@/lib/data/admin";
import { entityOr404, failure, guard, json } from "../../../_lib";

export const dynamic = "force-dynamic";
const bodySchema = z.strictObject({ status: z.enum(["draft", "published"]) });

/** Publish or unpublish. Publishing re-validates the whole record first. */
export async function POST(request: Request, ctx: { params: Promise<{ entity: string; id: string }> }) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const { entity: raw, id } = await ctx.params;
  const entity = entityOr404(raw);
  if (entity instanceof Response) return entity;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "status must be draft or published" }, 422);
  const result = await setContentStatus(entity, id, parsed.data.status);
  if (!result.ok) return failure(result);
  revalidateContent(entity, result.slug);
  return json({ ok: true });
}
