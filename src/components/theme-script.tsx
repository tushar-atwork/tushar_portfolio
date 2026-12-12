"use client";

/**
 * Applies the stored theme before first paint. The script runs from the server HTML;
 * on the client it is marked as data so React 19 does not warn about rendering a
 * <script> (see the Next.js guide "Preventing flash before hydration").
 */
export function ThemeScript({ fallback }: { fallback: "system" | "light" | "dark" }) {
  const code = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"&&t!=="system")t=${JSON.stringify(fallback)};if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
