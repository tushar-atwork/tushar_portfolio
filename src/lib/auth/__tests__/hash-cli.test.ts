import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { checkPassword } from "../password";

function runCli(input: string, extraArgs: string[] = []) {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "scripts/hash-password.ts", ...extraArgs], {
    input,
    encoding: "utf8",
    cwd: process.cwd(),
  });
  const line = result.stdout.split(/\r?\n/).find((l) => l.startsWith("$argon2id$"));
  return { ...result, hash: line };
}

describe("npm run admin:hash (scripts/hash-password.ts)", () => {
  const BOM = String.fromCharCode(0xfeff);

  it("hashes a piped password; the hash verifies and the password is not echoed", async () => {
    const pw = "a-strong-test-password-1";
    const { status, hash, stdout, stderr } = runCli(pw);
    expect(status).toBe(0);
    expect(hash).toBeDefined();
    expect(await checkPassword(hash!, pw)).toBe("ok");
    expect(stdout + stderr).not.toContain(pw);
  }, 30_000);

  it("ignores a leading byte-order mark and trailing newline (Windows PowerShell pipes)", async () => {
    const pw = "another-strong-password-2";
    const { hash } = runCli(`${BOM}${pw}\r\n`);
    expect(await checkPassword(hash!, pw)).toBe("ok");
    expect(await checkPassword(hash!, BOM + pw)).toBe("mismatch");
  }, 30_000);

  it("rejects short passwords unless --allow-weak (development only) is passed, and never below 8", async () => {
    expect(runCli("short-pw-1").status).toBe(1);
    const weak = runCli("short-pw-1", ["--allow-weak"]);
    expect(weak.status).toBe(0);
    expect(weak.stderr).toMatch(/local development only/i);
    expect(runCli("short1", ["--allow-weak"]).status).toBe(1);
  }, 60_000);
});