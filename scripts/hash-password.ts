// Usage: npm run admin:hash
//   Prompts (hidden) for the admin password, twice, and prints an Argon2id hash for ADMIN_PASSWORD_HASH.
//   Non-interactive: printf '%s' "$PASSWORD" | npm run admin:hash   (avoid putting passwords in shell history)
import { hashPassword } from "../src/lib/auth/password.ts";

const ALLOW_WEAK = process.argv.includes("--allow-weak"); // LOCAL DEVELOPMENT ONLY
const MIN_LENGTH = ALLOW_WEAK ? 8 : 12;

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stderr.write(prompt);
    if (!stdin.isTTY) {
      let data = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (chunk) => (data += chunk));
      // Windows PowerShell 5.1 prepends a byte-order mark to piped text; it is not part of the password.
      const bom = String.fromCharCode(0xfeff);
      stdin.on("end", () => resolve((data.startsWith(bom) ? data.slice(1) : data).replace(/\r?\n$/, "")));
      stdin.on("error", reject);
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (char: string) => {
      for (const c of char) {
        if (c === "\u0003") { stdin.setRawMode(false); process.stderr.write("\n"); process.exit(130); }
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener("data", onData);
          process.stderr.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

const first = await readHidden("Admin password: ");
if (first.length < MIN_LENGTH) {
  console.error(`Password must be at least ${MIN_LENGTH} characters.`);
  process.exit(1);
}
if (process.stdin.isTTY) {
  const second = await readHidden("Repeat password: ");
  if (second !== first) {
    console.error("Passwords do not match.");
    process.exit(1);
  }
}

if (ALLOW_WEAK) console.error("WARNING: --allow-weak is for local development only. Use a strong password (12+ chars) for any deployed environment.");
const hash = await hashPassword(first);
console.log("\nArgon2id hash (use as-is in the Vercel dashboard / process environment):\n");
console.log(hash);
console.log("\nFor a local .env.local file, `$` must be escaped or Next.js will expand it:\n");
console.log(`ADMIN_PASSWORD_HASH=${hash.replaceAll("$", "\\$")}`);