import Link from "next/link";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, ENTITY_KEYS } from "@/lib/cms/entities";
import { getContentCounts } from "@/lib/data/admin";
import { getChatSettings } from "@/lib/data/chat-settings";
import { geminiKeyStatus, getResumeInfo } from "@/lib/data/private-docs";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireAdminPage();
  const [counts, key, chat, resume] = await Promise.all([getContentCounts(), geminiKeyStatus(), getChatSettings(), getResumeInfo()]);
  const ready = chat.enabled && (key.source === "saved" || key.source === "environment");
  const content = [["profile", "Profile"] as const, ...ENTITY_KEYS.map((k) => [k, ENTITIES[k].plural] as const)];
  return (
    <>
      <h1>Dashboard</h1>
      <p className="muted">Everything starts as a draft. Nothing is public until you publish it.</p>

      <h2>Setup</h2>
      <ul className="admin-cards">
        <li>
          <Link href={adminHref("assistant")}>AI assistant</Link>
          <span className={`badge-status ${ready ? "ok" : "warn"}`}>{ready ? "Ready" : !chat.enabled ? "Switched off" : "Needs an API key"}</span>
        </li>
        <li>
          <Link href={adminHref("resume")}>Resume</Link>
          <span className={`badge-status ${resume ? "ok" : "warn"}`}>{resume ? "Uploaded" : "Not uploaded"}</span>
        </li>
        <li>
          <Link href={adminHref("settings")}>Site &amp; display</Link>
          <span className="muted">Story, sections, sounds, SEO</span>
        </li>
      </ul>

      <h2>Content</h2>
      <ul className="admin-cards">
        {content.map(([key, label]) => (
          <li key={key}>
            <Link href={adminHref(key)}>{label}</Link>
            <span><strong>{counts[key].published}</strong> published{counts[key].draft > 0 && <span className="muted"> · {counts[key].draft} draft</span>}</span>
          </li>
        ))}
      </ul>
      <p className="muted">Signed in until {session.expiresAt.toUTCString()}.</p>
    </>
  );
}
