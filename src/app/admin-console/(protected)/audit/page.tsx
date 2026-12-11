import Link from "next/link";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { listAuditLogs } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdminPage();
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const log = await listAuditLogs(page);
  return (
    <>
      <h1>Audit log</h1>
      <p className="muted">Field names only; values are never recorded.</p>
      <table>
        <thead><tr><th scope="col">Time (UTC)</th><th scope="col">Action</th><th scope="col">Item</th><th scope="col">Summary</th><th scope="col">Fields</th></tr></thead>
        <tbody>
          {log.items.map((e) => (
            <tr key={e.id}>
              <td>{e.createdAt?.replace("T", " ").slice(0, 19)}</td><td>{e.action}</td><td>{e.entityType}</td>
              <td>{e.summary}</td><td>{e.changedFields.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <nav aria-label="Pagination" className="pager">
        {log.page > 1 && <Link href={adminHref(`audit?page=${log.page - 1}`)}>Previous</Link>}
        <span> Page {log.page} </span>
        {log.hasMore && <Link href={adminHref(`audit?page=${log.page + 1}`)}>Next</Link>}
      </nav>
    </>
  );
}
