import { revalidateContent } from "@/lib/cms/revalidate";
import { saveSettings } from "@/lib/data/admin";
import { failure, guard, json } from "../_lib";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const result = await saveSettings(g.body);
  if (!result.ok) return failure(result);
  revalidateContent("settings");
  return json({ ok: true });
}
