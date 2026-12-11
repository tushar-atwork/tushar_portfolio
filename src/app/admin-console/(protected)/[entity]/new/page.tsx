import { notFound } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, isEntityKey } from "@/lib/cms/entities";
import { ContentForm } from "../../_components/content-form";

export const dynamic = "force-dynamic";

export default async function NewPage({ params }: { params: Promise<{ entity: string }> }) {
  const session = await requireAdminPage();
  const { entity } = await params;
  if (!isEntityKey(entity)) notFound();
  const config = ENTITIES[entity];
  return (
    <>
      <h1>New {config.singular}</h1>
      <p className="muted">Created as a draft. Publish it from its edit page.</p>
      <ContentForm
        fields={config.fields}
        initial={{ order: 0, featured: false, current: false, approvedForPublicChat: false }}
        csrfToken={session.csrfToken}
        saveUrl={`/api/admin/content/${entity}`}
        saveMethod="POST"
        editBase={adminHref(entity)}
        listHref={adminHref(entity)}
        noun={config.singular}
      />
    </>
  );
}
