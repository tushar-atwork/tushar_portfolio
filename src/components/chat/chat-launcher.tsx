"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

// The chat UI loads only after the visitor asks for it, so it never costs the first page load.
const ChatPanel = dynamic(() => import("./chat-panel").then((m) => m.ChatPanel), { ssr: false });

export type ChatMode = "site" | "universe";

export function ChatLauncher({ mode, variant = "floating" }: { mode: ChatMode; variant?: "floating" | "inline" }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      {!open && (
        <button ref={trigger} type="button" className={`chat-launcher chat-launcher-${variant}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Ask about Tushar
        </button>
      )}
      {open && (
        <ChatPanel
          mode={mode}
          onClose={() => {
            setOpen(false);
            // The trigger remounts after closing; return focus to it.
            requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".chat-launcher")?.focus());
          }}
        />
      )}
    </>
  );
}
