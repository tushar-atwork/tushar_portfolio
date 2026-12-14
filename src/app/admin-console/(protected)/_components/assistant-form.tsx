"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEFAULT_ASSISTANT, type AssistantText } from "@/lib/assistant";
import type { ChatSettings } from "@/lib/data/chat-settings";
import { adminRequest, NoticeLine, type Notice } from "./admin-request";

const LIMITS = [
  ["maxInputChars", "Longest question (characters)"], ["maxOutputTokens", "Longest answer (tokens)"], ["historyLimit", "Messages remembered in a chat"],
  ["perIpPerHour", "Questions per visitor per hour"], ["dailyRequestBudget", "Questions per day, all visitors"], ["dailyTokenBudget", "Tokens per day, all visitors"],
] as const;

export function AssistantForm({ csrfToken, assistant, chat, defaultModel }: { csrfToken: string; assistant: AssistantText; chat: ChatSettings; defaultModel: string }) {
  const router = useRouter();
  const [look, setLook] = useState(assistant);
  const [suggestions, setSuggestions] = useState(assistant.suggestions.join("\n"));
  const [c, setC] = useState(chat);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const res = await adminRequest(csrfToken, "PUT", "/api/admin/content/settings", {
      assistant: { ...look, suggestions: suggestions.split("\n").map((s) => s.trim()).filter(Boolean) },
      chat: { ...c, model: c.model?.trim() ?? "", instructions: c.instructions?.trim() ?? "" },
    });
    setNotice(res.ok
      ? { kind: "ok", text: "Assistant saved." }
      : { kind: "error", text: res.issues.length ? res.issues.map((i) => `${i.path}: ${i.message}`).join(". ") : res.message ?? "The request failed." });
    setBusy(false);
    if (res.ok) router.refresh();
  }

  return (
    <form className="cms-form" onSubmit={save} noValidate>
      <fieldset>
        <legend>On your site</legend>
        <label><input type="checkbox" checked={c.enabled} onChange={(e) => setC({ ...c, enabled: e.target.checked })} /> Answer questions</label>
        <label><input type="checkbox" checked={look.visible} onChange={(e) => setLook({ ...look, visible: e.target.checked })} /> Show the chat button</label>
        <label htmlFor="buttonLabel">Button and window title</label>
        <input id="buttonLabel" maxLength={40} placeholder={DEFAULT_ASSISTANT.buttonLabel} value={look.buttonLabel} onChange={(e) => setLook({ ...look, buttonLabel: e.target.value })} />
        <label htmlFor="welcome">Welcome message</label>
        <textarea id="welcome" rows={2} maxLength={300} placeholder={DEFAULT_ASSISTANT.welcome} value={look.welcome} onChange={(e) => setLook({ ...look, welcome: e.target.value })} />
        <label htmlFor="suggestions">Suggested questions (one per line, up to 6)</label>
        <textarea id="suggestions" rows={5} value={suggestions} onChange={(e) => setSuggestions(e.target.value)} />
      </fieldset>

      <fieldset>
        <legend>How it answers</legend>
        <label htmlFor="model">Gemini model</label>
        <input id="model" maxLength={80} list="models" placeholder={defaultModel} value={c.model ?? ""} onChange={(e) => setC({ ...c, model: e.target.value })} />
        <datalist id="models"><option value="gemini-2.5-flash" /><option value="gemini-2.5-flash-lite" /><option value="gemini-2.5-pro" /></datalist>
        <label htmlFor="instructions">Tone and extra instructions</label>
        <textarea id="instructions" rows={5} maxLength={1500} placeholder="For example: be warm and brief, and mention that I am open to developer roles." value={c.instructions ?? ""} onChange={(e) => setC({ ...c, instructions: e.target.value })} />
        <p className="muted">These shape the style. The safety rules (no invented facts, no private data) always apply.</p>
      </fieldset>

      <fieldset>
        <legend>Limits (these protect your Google quota)</legend>
        <div className="field-grid">
          {LIMITS.map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`chat-${key}`}>{label}</label>
              <input id={`chat-${key}`} type="number" min={1} value={Number.isNaN(c[key]) ? "" : c[key]} onChange={(e) => setC({ ...c, [key]: e.target.value === "" ? NaN : Number(e.target.value) })} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="save-bar">
        <NoticeLine notice={notice} />
        <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save assistant"}</button>
      </div>
    </form>
  );
}
