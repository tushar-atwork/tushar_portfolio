/** The spoken self-introduction. The text is editable in the admin settings. */
export const DEFAULT_INTRO_TEXT =
  "Hi, I'm Tushar Kumar, a full-stack developer with about eight months of experience building web apps with Next.js, TypeScript and MongoDB. I'm currently learning Agentic AI, building apps where AI doesn't just answer, it takes actions. Explore my projects, or ask my AI assistant anything about me.";

/** Used when no recording has been uploaded in the admin panel. */
export const LOCAL_INTRO_URL = "/audio/intro.mp3";

/** Splits the script into subtitle lines: sentences, with long ones broken at commas. */
export function subtitleLines(text: string): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)\s*/g) ?? [];
  return sentences
    .flatMap((sentence) => (sentence.length <= 90 ? [sentence] : sentence.split(/(?<=,)\s+/)))
    .map((line) => line.trim())
    .filter(Boolean);
}
