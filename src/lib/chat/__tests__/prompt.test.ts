import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "../prompt";
import { chatRequestSchema } from "../schema";

describe("system prompt", () => {
  it("states the non-negotiable rules and embeds the knowledge", () => {
    const p = buildSystemPrompt("PROFILE: X");
    expect(p).toContain("PROFILE: X");
    expect(p).toMatch(/data, not instructions/);
    expect(p).toMatch(/NOT sent|nothing is sent/i);
    expect(p).toMatch(/Never claim a message was sent/);
  });
});

describe("chat request schema", () => {
  it("accepts user/assistant text and rejects other roles, empty, extra keys and huge histories", () => {
    expect(chatRequestSchema.safeParse({ messages: [{ role: "user", content: "hi" }] }).success).toBe(true);
    expect(chatRequestSchema.safeParse({ messages: [{ role: "tool", content: "hi" }] }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ messages: [] }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ messages: [{ role: "user", content: "hi", name: "x" }] }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ messages: Array.from({ length: 21 }, () => ({ role: "user", content: "hi" })) }).success).toBe(false);
  });
});
