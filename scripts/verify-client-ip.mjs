// Usage: node scripts/verify-client-ip.mjs <deployment-url> <DIAG_TOKEN>
// Verifies, on a REAL Vercel deployment, that the IP used for rate limiting
// comes from platform-set headers and cannot be spoofed by the client.
const [, , base, token] = process.argv;
if (!base || !token) {
  console.error("Usage: node scripts/verify-client-ip.mjs <deployment-url> <DIAG_TOKEN>");
  process.exit(2);
}
const url = new URL("/api/diag/client-ip", base);
const SPOOF = "6.6.6.6";

async function call(extra = {}) {
  const res = await fetch(url, { headers: { "x-diag-token": token, ...extra } });
  if (res.status !== 200) throw new Error(`HTTP ${res.status} (is DIAG_TOKEN set on the deployment?)`);
  return res.json();
}

const plain = await call();
const spoofed = await call({
  "x-vercel-forwarded-for": SPOOF,
  "x-forwarded-for": SPOOF,
  "x-real-ip": SPOOF,
});

console.log("Plain request   :", JSON.stringify(plain));
console.log("Spoofed request :", JSON.stringify(spoofed));

const checks = [
  ["running on Vercel (VERCEL=1)", plain.onVercel === true],
  ["derived IP present", typeof plain.derivedIp === "string"],
  ["derived IP not the spoofed value", spoofed.derivedIp !== SPOOF],
  ["derived IP identical with and without spoofed headers", spoofed.derivedIp === plain.derivedIp],
  ["x-vercel-forwarded-for not client-controlled", spoofed.headers["x-vercel-forwarded-for"] !== SPOOF],
];
let ok = true;
for (const [name, pass] of checks) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  ok &&= pass;
}
console.log("\nManually confirm that derivedIp is YOUR public IP.");
process.exit(ok ? 0 : 1);