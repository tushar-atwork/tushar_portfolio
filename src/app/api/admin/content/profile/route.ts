import { revalidateContent } from "@/lib/cms/revalidate";
import { saveProfile } from "@/lib/data/admin";
import { failure, guard, json } from "../_lib";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const result = await saveProfile(g.body);
  if (!result.ok) return failure(result);
  revalidateContent("profile");
  return json({ ok: true });
}
