import { tool } from "ai";
import { z } from "zod";
import { contactInputSchema } from "../contact/schema.ts";
import { parseFocusAction, type FocusAction } from "../universe/actions.ts";
import { NODE_IDS } from "../universe/nodes.ts";
import type { ContactDraft } from "./schema.ts";

/**
 * The ONLY capabilities the model has. None of them touches the database for
 * writing and none can send anything:
 *  - focusNode: returns a validated frontend action (the browser re-validates it);
 *  - sendMessageToTushar: prepares a DRAFT for the visitor to review; sending is
 *    a separate, explicit visitor action on the contact API;
 *  - lookupNotes: read-only search over notes approved for chat.
 */
export type ChatCollector = { actions: FocusAction[]; draft: ContactDraft | null };
export type NoteSearch = (query: string) => Promise<Array<{ title: string; content: string }>>;

export function createChatTools(collector: ChatCollector, searchNotes: NoteSearch) {
  return {
    focusNode: tool({
      description: "Move the 3D universe camera to a section of the portfolio, or back to the overview (null).",
      inputSchema: z.object({ nodeId: z.enum(NODE_IDS).nullable() }),
      execute: async ({ nodeId }) => {
        const action = parseFocusAction({ type: "focusNode", nodeId });
        if (!action) return { ok: false as const };
        collector.actions = [action]; // a camera can only be in one place: the last call wins
        return { ok: true as const, focused: nodeId };
      },
    }),
    sendMessageToTushar: tool({
      description:
        "Prepare a DRAFT message to Tushar for the visitor to review. It is NOT sent. The visitor must review it and press Send themselves.",
      inputSchema: z.object({ message: z.string().describe("The message text, written in the visitor's voice.") }),
      execute: async ({ message }) => {
        const parsed = contactInputSchema.shape.message.safeParse(message);
        if (!parsed.success) return { status: "invalid" as const, note: "The message must be 10 to 4000 characters of plain text." };
        collector.draft = { message: parsed.data };
        return { status: "draft_ready_awaiting_visitor_confirmation" as const, note: "NOT sent. Tell the visitor to review the draft and press Send." };
      },
    }),
    lookupNotes: tool({
      description: "Search Tushar's public notes for more detail.",
      inputSchema: z.object({ query: z.string().max(200) }),
      execute: async ({ query }) => ({ notes: await searchNotes(query) }),
    }),
  };
}
