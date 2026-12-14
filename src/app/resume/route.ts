import { getPublishedProfile } from "@/lib/data/public";
import { getResumeFile } from "@/lib/data/private-docs";

export const dynamic = "force-dynamic";

/** The resume uploaded in the admin area. `?view=1` shows it in the page's preview instead of saving it. */
export async function GET(request: Request) {
  const disposition = new URL(request.url).searchParams.get("view") === "1" ? "inline" : "attachment";
  const file = await getResumeFile();
  if (!file) return new Response("Not found", { status: 404 });
  const name = ((await getPublishedProfile())?.name ?? "Resume").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "Resume";
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${name}-Resume.pdf"`,
      "Cache-Control": "no-cache",
    },
  });
}
