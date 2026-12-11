import Link from "next/link";

export default function SiteNotFound() {
  return (
    <section className="page container-narrow">
      <h1>Page not found</h1>
      <p className="muted">That page does not exist or is not published.</p>
      <p><Link href="/">Back to home</Link></p>
    </section>
  );
}
