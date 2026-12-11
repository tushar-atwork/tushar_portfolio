import { z } from "zod";
import { revalidateContent } from "@/lib/cms/revalidate";
import { setProfileStatus } from "@/lib/data/admin";
import { failure, guard, json } from "../../_lib";

export const dynamic = "force-dynamic";
const bodySchema = z.strictObject({ status: z.enum(["draft", "published"]) });

export async function POST(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const parsed = bodySchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "status must be draft or published" }, 422);
  const result = await setProfileStatus(parsed.data.status);
  if (!result.ok) return failure(result);
  revalidateContent("profile");
  return json({ ok: true });
}
