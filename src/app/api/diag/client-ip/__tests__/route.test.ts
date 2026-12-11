import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";

afterEach(() => vi.unstubAllEnvs());
const TOKEN = "t".repeat(32);
const req = (headers: Record<string, string> = {}) => new Request("https://x.test/api/diag/client-ip", { headers });

describe("/api/diag/client-ip", () => {
  it("is invisible (404) when DIAG_TOKEN is not configured", async () => {
    vi.stubEnv("DIAG_TOKEN", "");
    expect((await GET(req({ "x-diag-token": TOKEN }))).status).toBe(404);
  });
  it("is 404 for a missing or wrong token", async () => {
    vi.stubEnv("DIAG_TOKEN", TOKEN);
    expect((await GET(req())).status).toBe(404);
    expect((await GET(req({ "x-diag-token": "w".repeat(32) }))).status).toBe(404);
    expect((await GET(req({ "x-diag-token": "short" }))).status).toBe(404);
  });
  it("reports derived IP and raw headers for the correct token", async () => {
    vi.stubEnv("DIAG_TOKEN", TOKEN);
    vi.stubEnv("VERCEL", "1");
    const res = await GET(req({ "x-diag-token": TOKEN, "x-vercel-forwarded-for": "203.0.113.5", "x-forwarded-for": "6.6.6.6" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ onVercel: true, derivedIp: "203.0.113.5" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});