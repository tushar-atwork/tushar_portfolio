import { describe, expect, it } from "vitest";
import { contactInputSchema } from "../schema";

const ok = { name: "Ada", email: "ada@example.com", message: "Hello there, nice portfolio." };
describe("contactInputSchema", () => {
  it("accepts a valid message and trims", () => {
    expect(contactInputSchema.parse({ ...ok, name: "  Ada  " }).name).toBe("Ada");
  });
  it("rejects control characters, newlines in names, bad emails and size abuse", () => {
    expect(contactInputSchema.safeParse({ ...ok, name: "Ada\nBcc: x" }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...ok, message: "hello\u0000world, long enough" }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...ok, email: "a@b" }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...ok, message: "x".repeat(4001) }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...ok, message: "short" }).success).toBe(false);
  });
  it("allows newlines in the message", () => {
    expect(contactInputSchema.safeParse({ ...ok, message: "line one\nline two is long" }).success).toBe(true);
  });
  it("is strict: unknown keys are rejected", () => {
    expect(contactInputSchema.safeParse({ ...ok, status: "read" }).success).toBe(false);
  });
});
