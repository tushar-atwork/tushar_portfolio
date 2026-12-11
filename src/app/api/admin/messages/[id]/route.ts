import { z } from "zod";
import { deleteMessage, setMessageStatus } from "@/lib/data/admin-messages";
import { MESSAGE_STATUSES } from "@/lib/contact/schema";
import { guard, json } from "../../content/_lib";

export const dynamic = "force-dynamic";
const bodySchema = z.strictObject({ status: z.enum(MESSAGE_STATUSES) });

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation" }, 422);
  const result = await setMessageStatus((await ctx.params).id, parsed.data.status);
  if (result === "invalid") return json({ error: "invalid_id" }, 400);
  if (result === "not_found") return json({ error: "not_found" }, 404);
  return json({ ok: true });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard(request, false);
  if (!g.ok) return g.response;
  const result = await deleteMessage((await ctx.params).id);
  if (result === "invalid") return json({ error: "invalid_id" }, 400);
  if (result === "not_found") return json({ error: "not_found" }, 404);
  if (result === "must_archive") return json({ error: "must_archive", message: "Archive the message before deleting it." }, 409);
  return json({ ok: true });
}
