import { createGoogle } from "@ai-sdk/google";
import { generateText } from "ai";
import { z } from "zod";
import { writeAuditLog } from "@/lib/data/audit";
import { getChatSettings } from "@/lib/data/chat-settings";
import { readGeminiKey, removeGeminiKey, saveGeminiKey } from "@/lib/data/private-docs";
import { parseEnvSubset } from "@/lib/env";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit/limiter";
import { guard, json } from "../../content/_lib";

export const dynamic = "force-dynamic";

// The key is write-only here: no response ever contains it.
const saveSchema = z.strictObject({ apiKey: z.string().trim().regex(/^[A-Za-z0-9._-]{20,200}$/) });

const audit = (summary: string) =>
  writeAuditLog({ action: "settings_change", entityType: "settings", entityId: "settings", summary, changedFields: ["geminiApiKey"] });

export async function PUT(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const parsed = saveSchema.safeParse(g.body);
  if (!parsed.success) return json({ error: "validation", message: "That does not look like a Gemini API key." }, 422);
  await saveGeminiKey(parsed.data.apiKey);
  await audit("Saved a Gemini API key");
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const g = await guard(request, false);
  if (!g.ok) return g.response;
  await removeGeminiKey();
  await audit("Removed the saved Gemini API key");
  return json({ ok: true });
}

/** Sends one tiny request to Google with the key the site would use. */
export async function POST(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const limit = await checkRateLimit("uploadSession", g.session.jti);
  if (!limit.ok) return rateLimitResponse(limit);
  const env = parseEnvSubset(["GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_MODEL"], process.env);
  const apiKey = (await readGeminiKey()) ?? env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return json({ error: "no_key", message: "Save a key first." }, 409);
  const model = (await getChatSettings()).model || env.GEMINI_MODEL;
  try {
    await generateText({ model: createGoogle({ apiKey })(model), prompt: "Reply with OK.", maxOutputTokens: 64, maxRetries: 0, timeout: 15_000 });
    return json({ ok: true, message: `Google answered using ${model}. The assistant is ready.` });
  } catch (error) {
    // Only the status is passed on; the provider's message is not.
    const status = (error as { statusCode?: number }).statusCode;
    const message = status === 429 ? "The key works, but its Google quota is used up for now."
      : status === 404 ? `Google does not offer a model called ${model} for this key.`
        : status ? `Google rejected the request (HTTP ${status}). Check the key.` : "Could not reach Google. Try again.";
    return json({ error: "test_failed", message }, 502);
  }
}
