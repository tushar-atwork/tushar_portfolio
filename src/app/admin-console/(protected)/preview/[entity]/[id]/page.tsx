import Link from "next/link";
import { notFound } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, isEntityKey } from "@/lib/cms/entities";
import { getContent } from "@/lib/data/admin";
import { Preview } from "../../../_components/preview";

export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: { params: Promise<{ entity: string; id: string }> }) {
  await requireAdminPage();
  const { entity, id } = await params;
  if (!isEntityKey(entity)) notFound();
  const doc = await getContent(entity, id);
  if (!doc) notFound();
  const config = ENTITIES[entity];
  return (
    <>
      <p><Link href={adminHref(`${entity}/${id}`)}>Back to editor</Link></p>
      <Preview fields={config.fields} values={doc.values} status={doc.status} title={String(doc.values[config.titleField] ?? "")} />
    </>
  );
}
