import { z } from "zod";
import type { FocusAction } from "../universe/actions.ts";

/** Pure chat wire types and request validation (shared by the route and the browser widget). */

export const CHAT_HARD_LIMITS = { maxMessages: 20, maxAssistantChars: 4000 } as const;

export const chatMessageSchema = z.strictObject({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(CHAT_HARD_LIMITS.maxAssistantChars),
});

export const chatRequestSchema = z.strictObject({
  messages: z.array(chatMessageSchema).min(1).max(CHAT_HARD_LIMITS.maxMessages),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** A message the assistant drafted for Tushar. NOT sent: the visitor must review and press Send. */
export type ContactDraft = { message: string };

export type ChatReply = { reply: string; actions: FocusAction[]; draft: ContactDraft | null };
