import { resolveAssistant } from "@/lib/assistant";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { getSettings } from "@/lib/data/admin";
import { getChatSettings } from "@/lib/data/chat-settings";
import { geminiKeyStatus } from "@/lib/data/private-docs";
import { parseEnvSubset } from "@/lib/env";
import { AssistantForm } from "../_components/assistant-form";
import { GeminiKey } from "../_components/gemini-key";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const session = await requireAdminPage();
  const [settings, chat, key] = await Promise.all([getSettings(), getChatSettings(), geminiKeyStatus()]);
  const env = parseEnvSubset(["AI_ENABLED", "GEMINI_MODEL"], process.env);
  return (
    <>
      <h1>AI assistant</h1>
      <p className="muted">The chat button on your site. It answers only from your published content.</p>
      {!env.AI_ENABLED && <p className="msg msg-error" role="alert">The assistant is switched off by AI_ENABLED=false in the server environment.</p>}
      <GeminiKey status={key} csrfToken={session.csrfToken} />
      {settings ? (
        <AssistantForm csrfToken={session.csrfToken} assistant={resolveAssistant(settings.assistant)} chat={chat} defaultModel={env.GEMINI_MODEL} />
      ) : (
        <p role="alert">Settings are not initialised. Run <code>npm run db:setup -- --seed</code>.</p>
      )}
    </>
  );
}
