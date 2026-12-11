import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

/**
 * Architectural import boundaries (each later block overrides earlier ones,
 * and `no-restricted-imports` replaces rather than merges, so every block
 * lists the full set of patterns that apply to its files).
 *
 *  - three / @react-three/*  : only src/components/scene/** (lazy-loaded).
 *  - raw DB access (**\/db/*) : only the data layer, rate limiter, auth, scripts, tests.
 *  - admin data (**\/data/admin*) : only admin pages/APIs/lib.
 *
 * Public pages, public API routes and the chatbot must read content through
 * src/lib/data/public.ts, which can only ever return published content.
 */
const THREE = {
  group: ["three", "three/*", "@react-three/*"],
  message: "Import 3D libraries only inside src/components/scene/** (lazy-loaded).",
};
const RAW_DB = {
  group: ["**/db/*", "**/db/**"],
  message:
    "Raw database access is restricted. Use src/lib/data/public.ts for public reads (published-only) or a lib/data/admin function in admin code.",
};
const ADMIN_DATA = {
  group: ["**/data/admin", "**/data/admin.*", "**/data/admin/**", "./admin", "./admin.*", "./admin/**"],
  message: "Admin data access is only for admin pages, admin APIs and src/lib/admin/**.",
};

const restrict = (...patterns) => ({
  "no-restricted-imports": ["error", { patterns }],
});

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "node_modules/**", "coverage/**", "next-env.d.ts"]),

  // Default for all source: no 3D, no raw DB, no admin data.
  { files: ["src/**/*.{ts,tsx}"], rules: restrict(THREE, RAW_DB, ADMIN_DATA) },

  // Server data layer: may use the DB; must still keep 3D out.
  {
    files: [
      "src/lib/db/**/*.ts",
      "src/lib/data/**/*.ts",
      "src/lib/rate-limit/**/*.ts",
      "src/lib/auth/**/*.ts",
      "src/lib/cms/**/*.ts", // CMS validation reads the Zod schemas in db/schemas.ts
    ],
    rules: restrict(THREE, ADMIN_DATA),
  },
  // Admin data may be used by the admin data module itself and admin code.
  {
    files: ["src/lib/data/admin*.ts", "src/lib/data/admin/**/*.ts", "src/lib/admin/**/*.ts"],
    rules: restrict(THREE),
  },
  // Admin pages/APIs: admin data yes, raw DB no.
  {
    files: ["src/app/admin-console/**/*.{ts,tsx}", "src/app/api/admin/**/*.ts"],
    rules: restrict(THREE, RAW_DB),
  },
  // The public data layer must never import admin data (re-asserted after the block above).
  { files: ["src/lib/data/public.ts"], rules: restrict(THREE, ADMIN_DATA) },
  // The 3D scene may import 3D libraries but never the DB.
  { files: ["src/components/scene/**/*.{ts,tsx}"], rules: restrict(RAW_DB, ADMIN_DATA) },
  // Tests may use the DB directly (but not 3D).
  { files: ["src/**/__tests__/**/*.ts", "src/**/*.test.ts"], rules: restrict(THREE) },
]);
