import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { getAdminSession } from "@/lib/auth/require-admin";
import { bodyFont, displayFont } from "@/lib/site/fonts";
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
    <div className={`admin login-shell ${displayFont.variable} ${bodyFont.variable}`}>
      <main id="main" className="login-card">
        <p className="admin-brand">Studio</p>
        <h1>Admin sign in</h1>
        <LoginForm />
        <p className="muted"><Link href="/">← Back to the site</Link></p>
      </main>
    </div>
  );
}