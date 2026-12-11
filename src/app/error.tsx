"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Client-side hook point for a monitoring SDK; the server logs the real error.
    console.error("Route error", error.digest);
  }, [error]);

  return (
    <main id="main" className="container" role="alert">
      <h1>Something went wrong</h1>
      <p className="muted">An unexpected error occurred. Please try again.</p>
      <button type="button" onClick={() => reset()}>Try again</button>
    </main>
  );
}
