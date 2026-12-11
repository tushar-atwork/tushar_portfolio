import Link from "next/link";
import { notFound } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, isEntityKey } from "@/lib/cms/entities";
import { listContent } from "@/lib/data/admin";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ entity: string }>;
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
};

export default async function ListPage({ params, searchParams }: Props) {
  await requireAdminPage();
  const { entity } = await params;
  if (!isEntityKey(entity)) notFound();
  const config = ENTITIES[entity];
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const status = sp.status === "draft" || sp.status === "published" ? sp.status : undefined;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const list = await listContent(entity, { search: q, ...(status ? { status } : {}), page });

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (status) qs.set("status", status);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return adminHref(entity) + (s ? `?${s}` : "");
  };

  return (
    <>
      <h1>{config.plural}</h1>
      <p><Link href={adminHref(`${entity}/new`)}>New {config.singular}</Link></p>
      <form method="get" role="search" className="filters">
        <label htmlFor="q">Search</label>
        <input id="q" name="q" defaultValue={q} maxLength={100} />
        <label htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={status ?? ""}>
          <option value="">All</option><option value="draft">Draft</option><option value="published">Published</option>
        </select>
        <button type="submit">Filter</button>
      </form>
      {list.items.length === 0 ? (
        <p className="muted">Nothing found.</p>
      ) : (
        <table>
          <caption>{list.total} item{list.total === 1 ? "" : "s"}</caption>
          <thead>
            <tr>
              <th scope="col">Title</th><th scope="col">Status</th>
              {entity === "notes" && <th scope="col">Chatbot</th>}
              <th scope="col">Updated</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((item) => (
              <tr key={item.id}>
                <th scope="row">
                  <Link href={adminHref(`${entity}/${item.id}`)}>{item.title || "(untitled)"}</Link>
                  {item.secondary && <span className="muted"> · {item.secondary}</span>}
                </th>
                <td><span className={`badge badge-${item.status}`}>{item.status}</span></td>
                {entity === "notes" && <td>{item.approvedForPublicChat ? "approved" : "not approved"}</td>}
                <td>{item.updatedAt?.slice(0, 10) ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <nav aria-label="Pagination" className="pager">
        {list.page > 1 && <Link href={href(list.page - 1)}>Previous</Link>}
        <span> Page {list.page} </span>
        {list.hasMore && <Link href={href(list.page + 1)}>Next</Link>}
      </nav>
    </>
  );
}
