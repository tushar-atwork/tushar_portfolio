import "server-only";
import { createGoogle } from "@ai-sdk/google";
import { generateText, isStepCount, type LanguageModel } from "ai";
import { isSameOrigin } from "../auth/request-guards.ts";
import { getChatSettings, type ChatSettings } from "../data/chat-settings.ts";
import { readGeminiKey } from "../data/private-docs.ts";
import { parseEnvSubset } from "../env.ts";
import { captureException } from "../monitoring.ts";
import { RATE_POLICIES, checkIpRateLimit, consumeDailyBudget, rateLimitResponse, type LimiterDeps } from "../rate-limit/limiter.ts";
import { enforceScope, marked, onlyKnownLinks } from "./guard.ts";
import { buildKnowledge, searchNotes } from "./knowledge.ts";
import { buildSystemPrompt } from "./prompt.ts";
import { chatRequestSchema, type ChatReply } from "./schema.ts";
import { createChatTools, type ChatCollector, type NoteSearch } from "./tools.ts";

/**
 * POST /api/chat. Every gate fails closed and runs BEFORE the model is called:
 *   same-origin -> JSON/size -> per-IP limit (MongoDB) -> feature switches ->
 *   input length -> daily request budget -> daily token budget -> model.
 * Conversations are not stored or logged; monitoring receives metadata only.
 */
const MAX_BODY_BYTES = 40_000;
const MODEL_TIMEOUT_MS = 20_000;
const MAX_REPLY_CHARS = 2_000;
const H = { "Cache-Control": "no-store" } as const;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: H });

export type ChatDeps = {
  model?: LanguageModel;
  limiter?: LimiterDeps;
  settings?: ChatSettings;
  knowledge?: string;
  searchNotes?: NoteSearch;
};

export async function handleChat(request: Request, deps: ChatDeps = {}): Promise<Response> {
  if (!isSameOrigin(request.headers, new URL(request.url).host)) return json({ error: "forbidden_origin" }, 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return json({ error: "unsupported_media_type" }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return json({ error: "invalid_json" }, 400); }

  const parsed = chatRequestSchema.safeParse(raw);
  if (!parsed.success) return json({ error: "validation" }, 422);

  // Per-IP limit first: it also protects the database reads below.
  const ipLimit = await checkIpRateLimit("aiChatIp", request.headers, deps.limiter);
  if (!ipLimit.ok) return rateLimitResponse(ipLimit);

  let settings: ChatSettings;
  let apiKey: string | undefined;
  let modelName: string;
  try {
    const env = parseEnvSubset(["AI_ENABLED", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_MODEL"], process.env);
    apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!env.AI_ENABLED) return json({ error: "chat_disabled", message: "The assistant is not available right now." }, 503);
    settings = deps.settings ?? (await getChatSettings());
    modelName = settings.model || env.GEMINI_MODEL;
    // A key saved in the admin area wins over the environment.
    if (!deps.model && !deps.settings) apiKey = (await readGeminiKey()) ?? apiKey;
    if (!deps.model && !apiKey) return json({ error: "chat_disabled", message: "The assistant is not available right now." }, 503);
  } catch (error) {
    captureException(error, { area: "chat-config" });
    return json({ error: "temporarily_unavailable", message: "The assistant is not available right now." }, 503);
  }
  if (!settings.enabled) return json({ error: "chat_disabled", message: "The assistant is not available right now." }, 503);

  if (settings.perIpPerHour < RATE_POLICIES.aiChatIp.limit) {
    const tighter = await checkIpRateLimit("aiChatIpConfigured", request.headers, { ...deps.limiter, maxLimit: settings.perIpPerHour });
    if (!tighter.ok) return rateLimitResponse(tighter);
  }

  // Trim history to the configured window; the newest message must be the visitor's.
  const messages = parsed.data.messages.slice(-settings.historyLimit);
  const last = messages[messages.length - 1]!;
  if (last.role !== "user" || messages[0]!.role !== "user") return json({ error: "validation" }, 422);
  if (last.content.length > settings.maxInputChars) {
    return json({ error: "message_too_long", message: `Please keep messages under ${settings.maxInputChars} characters.` }, 422);
  }
  const clipped = messages.map((m) => ({ role: m.role, content: m.role === "user" ? m.content.slice(0, settings.maxInputChars) : marked(m.content.slice(0, 2000)) }));

  let knowledge: string;
  try {
    knowledge = deps.knowledge ?? (await buildKnowledge());
  } catch (error) {
    captureException(error, { area: "chat-knowledge" });
    return json({ error: "temporarily_unavailable", message: "The assistant is not available right now." }, 503);
  }
  const system = buildSystemPrompt(knowledge, settings.instructions);

  // Budgets are reserved up front from a conservative estimate (about 3 chars per token), so a failure never overspends.
  const inputChars = system.length + clipped.reduce((n, m) => n + m.content.length, 0);
  const estimate = Math.ceil(inputChars / 3) + settings.maxOutputTokens;
  const requests = await consumeDailyBudget("aiRequests", 1, settings.dailyRequestBudget, deps.limiter);
  if (!requests.ok) return rateLimitResponse(requests);
  const tokens = await consumeDailyBudget("aiTokens", estimate, settings.dailyTokenBudget, deps.limiter);
  if (!tokens.ok) return rateLimitResponse(tokens);

  const collector: ChatCollector = { actions: [], draft: null };
  try {
    const model = deps.model ?? createGoogle({ apiKey: apiKey! })(modelName);
    const result = await generateText({
      model,
      system,
      messages: clipped,
      tools: createChatTools(collector, deps.searchNotes ?? searchNotes),
      stopWhen: isStepCount(4),
      maxOutputTokens: settings.maxOutputTokens,
      temperature: 0.1,
      timeout: MODEL_TIMEOUT_MS,
    });
    const acted = collector.actions.length > 0 || collector.draft !== null;
    const reply = onlyKnownLinks(enforceScope(result.text || "", acted), knowledge).slice(0, MAX_REPLY_CHARS);
    const body: ChatReply = { reply, actions: collector.actions, draft: collector.draft };
    return json(body);
  } catch (error) {
    // Metadata only: never the visitor's text, the prompt or the provider's response.
    captureException(error, { area: "chat-model" });
    return json({ error: "assistant_unavailable", message: "The assistant had a problem. Please try again shortly." }, 502);
  }
}
