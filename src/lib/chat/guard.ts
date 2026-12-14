/**
 * Keeps the assistant on its subject, on the server, after the model has spoken.
 * The model marks every answer [ON] (about the owner) or [OFF] (anything else);
 * only [ON] answers reach the visitor. No mark counts as [OFF].
 */
export const OFF_TOPIC_REPLY = "I can only answer questions about Tushar and his work. You could ask about his skills, projects, experience, or how to get in touch.";

const MARK = /^[\s*_`>]*\[(ON|OFF)\]\s*/i;
const URL_PATTERN = /\bhttps?:\/\/[^\s<>()[\]"'`]+/gi;
const trimUrl = (url: string) => url.replace(/[.,;:!?*_]+$/, "");

/** `acted`: the model also used a site tool (showed a section, drafted a message), which is on topic by itself. */
export function enforceScope(text: string, acted: boolean): string {
  const mark = MARK.exec(text)?.[1]?.toUpperCase();
  const rest = text.replace(MARK, "").replace(/\[(ON|OFF)\]\s*/gi, "").trim();
  if (acted) return rest || "Done. Have a look.";
  return mark === "ON" && rest ? rest : OFF_TOPIC_REPLY;
}

/** Drops any link that is not in the published content, so the model cannot send visitors elsewhere. */
export function onlyKnownLinks(reply: string, knowledge: string): string {
  const key = (url: string) => trimUrl(url).replace(/\/+$/, "").toLowerCase();
  const known = new Set((knowledge.match(URL_PATTERN) ?? []).map(key));
  return reply.replace(URL_PATTERN, (found) => (known.has(key(found)) ? found : `(link removed)${found.slice(trimUrl(found).length)}`));
}

/** Earlier answers are shown to the model with their marks, so it keeps using them. */
export const marked = (answer: string) => `${answer === OFF_TOPIC_REPLY ? "[OFF]" : "[ON]"} ${answer}`;
