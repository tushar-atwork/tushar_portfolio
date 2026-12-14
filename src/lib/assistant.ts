/** Owner-editable wording of the assistant, and which parts of the home page are shown. Safe on both sides. */
export type AssistantText = { visible: boolean; buttonLabel: string; welcome: string; suggestions: string[] };

export const DEFAULT_ASSISTANT: AssistantText = {
  visible: true,
  buttonLabel: "Ask about Tushar",
  welcome: "Hi! I'm Tushar's AI assistant. What would you like to know about Tushar?",
  suggestions: ["What are Tushar's main skills?", "Which projects has Tushar built?", "What is Tushar's work experience?", "What did Tushar study?"],
};

export function resolveAssistant(saved: Partial<AssistantText> | undefined | null): AssistantText {
  return {
    visible: saved?.visible ?? true,
    buttonLabel: saved?.buttonLabel?.trim() || DEFAULT_ASSISTANT.buttonLabel,
    welcome: saved?.welcome?.trim() || DEFAULT_ASSISTANT.welcome,
    suggestions: saved?.suggestions ?? DEFAULT_ASSISTANT.suggestions,
  };
}

export const DISPLAY_SWITCHES = [
  ["opening", "Opening ID badge", "The card that hangs in front of the story and zooms in."],
  ["titleCards", "Title cards", "Full-screen act titles between parts of the day."],
  ["deskScreen", "Working desk screen", "The zoom into the laptop with your skills and projects."],
  ["finale", "Portfolio at the end", "The scrollable portfolio the story grows into."],
  ["playback", "Auto play and skip buttons", "Lets visitors watch the story without scrolling."],
  ["auto3d", "Start 3D automatically", "Off: visitors see the plain page until they switch 3D on."],
] as const;

export type DisplaySwitch = (typeof DISPLAY_SWITCHES)[number][0];
export type Display = Record<DisplaySwitch, boolean> & { hiddenChapters: string[] };

export function resolveDisplay(saved: Partial<Display> | undefined | null): Display {
  const on = Object.fromEntries(DISPLAY_SWITCHES.map(([key]) => [key, saved?.[key] ?? true])) as Record<DisplaySwitch, boolean>;
  return { ...on, hiddenChapters: saved?.hiddenChapters ?? [] };
}
