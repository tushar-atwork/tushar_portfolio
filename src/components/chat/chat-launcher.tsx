"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { play } from "@/lib/sound/engine";
import { AiIcon } from "./ai-icon";
import type { AssistantText } from "@/lib/assistant";

// The chat UI loads only after the visitor asks for it, so it never costs the first page load.
const ChatPanel = dynamic(() => import("./chat-panel").then((m) => m.ChatPanel), { ssr: false });

export function ChatLauncher({ text }: { text: AssistantText }) {
  const [open, setOpen] = useState(false);
  /** Once opened, the panel stays mounted so closing it does not lose the conversation. */
  const [used, setUsed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      {!open && (
        <button ref={trigger} type="button" className="chat-launcher chat-launcher-floating" aria-haspopup="dialog" onClick={() => { play("chat-open"); setUsed(true); setOpen(true); }}>
          <AiIcon />
          <span className="chat-launcher-label">{text.buttonLabel}</span>
        </button>
      )}
      {used && (
        <ChatPanel
          text={text}
          open={open}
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
