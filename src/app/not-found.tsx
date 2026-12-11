import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="container">
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist.</p>
      <p><Link href="/">Back to home</Link></p>
    </main>
  );
}
