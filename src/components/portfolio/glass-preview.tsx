"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useScrollFlare } from "@/components/effects/scroll-flare";
import type { ShowcaseItem } from "./types";

/**
 * The frosted card with a title and short description. Any element carrying
 * data-glass="<key>" opens it; without JavaScript those links behave as usual.
 */
export default function GlassPreview({ items }: { items: ShowcaseItem[] }) {
  const [item, setItem] = useState<ShowcaseItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  // Shares this on-demand file: the cards it moves are the ones that open here.
  useScrollFlare();

  useEffect(() => {
    const show = (key: string | undefined) => {
      const found = items.find((i) => i.key === key);
      if (found) setItem(found);
      return !!found;
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as Element;
      // Links that leave the site keep doing that.
      if (target.closest("a[target=_blank]")) return;
      const trigger = target.closest<HTMLElement>("[data-glass]");
      if (trigger && show(trigger.dataset.glass)) e.preventDefault();
    };
    const onOpen = (e: Event) => { show((e as CustomEvent<string>).detail); };
    const onPop = () => setItem(null);
    // Capture, so a card's link is stopped before the router follows it.
    document.addEventListener("click", onClick, true);
    window.addEventListener("glass:open", onOpen);
    window.addEventListener("popstate", onPop);
    document.documentElement.dataset.glassReady = "";
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("glass:open", onOpen);
      window.removeEventListener("popstate", onPop);
      delete document.documentElement.dataset.glassReady;
    };
  }, [items]);

  useEffect(() => {
    if (item && !dialog.current?.open) dialog.current?.showModal();
  }, [item]);

  if (!item) return null;
  const close = () => dialog.current?.close();

  return createPortal(
    <dialog ref={dialog} className="glass-dialog" aria-labelledby="glass-h" onClose={() => setItem(null)} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="glass-card">
        <button type="button" className="glass-close" onClick={close} aria-label="Close">×</button>
        <p className="glass-kicker">{item.kicker}</p>
        <h2 id="glass-h">{item.title}</h2>
        <p className="glass-text">{item.text}</p>
        {item.note && <p className="glass-note">{item.note}</p>}
        {item.links.length > 0 && (
          <p className="glass-links">
            {item.links.map((l) => l.href.startsWith("/")
              ? <Link key={l.href} href={l.href} onClick={close}>{l.label}</Link>
              : <a key={l.href} href={l.href} rel="noopener noreferrer" target="_blank">{l.label}<span className="sr-only"> (opens in a new tab)</span></a>)}
          </p>
        )}
      </div>
      {item.tags.length > 0 && (
        <div className="glass-ticker">
          {/* Twice over, so the slow scroll has no seam. */}
          <div>
            <ul aria-label="Details">{item.tags.map((t) => <li key={t}>{t}</li>)}</ul>
            <ul aria-hidden="true">{item.tags.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>
      )}
    </dialog>,
    document.querySelector(".neon") ?? document.body,
  );
}
