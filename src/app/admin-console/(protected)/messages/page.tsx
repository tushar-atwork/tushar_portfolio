import Link from "next/link";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { isMessageStatus, listMessages } from "@/lib/data/admin-messages";
import { MessageActions } from "./message-actions";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ page?: string; status?: string }> }) {
  const session = await requireAdminPage();
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const status = isMessageStatus(sp.status) ? sp.status : undefined;
  const inbox = await listMessages(status, page);
  const q = (extra: string) => adminHref(`messages?${status ? `status=${status}&` : ""}${extra}`);
  return (
    <>
      <h1>Messages</h1>
      <p className="muted">{inbox.newCount} new. Visitor text is shown as plain text and is never rendered as HTML.</p>
      <nav aria-label="Filter messages" className="pager">
        <Link href={adminHref("messages")}>All</Link>{" "}
        {(["new", "read", "archived", "spam"] as const).map((s) => (<Link key={s} href={adminHref(`messages?status=${s}`)}>{s} </Link>))}
      </nav>
      {inbox.items.length === 0 && <p>No messages.</p>}
      <ul className="inbox">
        {inbox.items.map((m) => (
          <li key={m.id} className="card">
            <p><strong>{m.name}</strong> &lt;{m.email}&gt; <span className="muted">{m.createdAt?.replace("T", " ").slice(0, 19)} UTC · {m.status}</span></p>
            <p style={{ whiteSpace: "pre-wrap" }}>{m.message}</p>
            <MessageActions id={m.id} status={m.status} csrfToken={session.csrfToken} />
          </li>
        ))}
      </ul>
      <nav aria-label="Pagination" className="pager">
        {inbox.page > 1 && <Link href={q(`page=${inbox.page - 1}`)}>Previous</Link>}
        <span> Page {inbox.page} </span>
        {inbox.hasMore && <Link href={q(`page=${inbox.page + 1}`)}>Next</Link>}
      </nav>
    </>
  );
}
