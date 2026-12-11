import type { Metadata } from "next";

// Never indexed, never cached. Authentication is enforced per page/handler, not here.
export const metadata: Metadata = {
  title: { absolute: "Admin" },
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="container">{children}</div>;
}