import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { getAdminSession } from "@/lib/auth/require-admin";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

// Public page, but never indexed. Proxy also sends X-Robots-Tag and no-store.
export const metadata: Metadata = {
  title: { absolute: "Sign in" },
  robots: { index: false, follow: false, nocache: true },
};

/** Already-signed-in visitors go straight to the dashboard. No registration exists. */
export default async function LoginPage() {
  if (await getAdminSession()) redirect(adminHref());
  return (
    <main id="main" className="container">
      <h1>Admin sign in</h1>
      <LoginForm />
    </main>
  );
}