import { afterEach, describe, expect, it, vi } from "vitest";
import { captureException, redact, setMonitoringSink } from "../monitoring";

afterEach(() => {
  setMonitoringSink(undefined);
  vi.restoreAllMocks();
});

describe("redact", () => {
  it("redacts sensitive keys recursively", () => {
    const out = redact({ user: { email: "a@b.c", password: "x", name: "ok" }, token: "t" }) as { user: Record<string, string>; token: string };
    expect(out.user.email).toBe("[redacted]");
    expect(out.user.password).toBe("[redacted]");
    expect(out.user.name).toBe("ok");
    expect(out.token).toBe("[redacted]");
  });
});

describe("captureException", () => {
  it("logs the error message and forwards redacted context to the sink", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sink = { captureException: vi.fn() };
    setMonitoringSink(sink);
    captureException(new Error("boom"), { route: "/x", sessionId: "secret" });
    expect(spy.mock.calls[0]?.[0]).toContain("boom");
    expect(spy.mock.calls[0]?.[0]).not.toContain("secret");
    expect(sink.captureException).toHaveBeenCalledWith(expect.any(Error), { route: "/x", sessionId: "[redacted]" });
  });
  it("never throws when the sink fails", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setMonitoringSink({ captureException: () => { throw new Error("sink down"); } });
    expect(() => captureException(new Error("x"))).not.toThrow();
  });
});

