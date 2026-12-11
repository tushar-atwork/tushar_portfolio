import { notFound } from "next/navigation";
import { getCloudinaryConfig } from "@/lib/media/cloudinary";
import { getImages } from "@/lib/data/admin-media";
import { ImageManager } from "../../_components/image-manager";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { ENTITIES, isEntityKey } from "@/lib/cms/entities";
import { getContent } from "@/lib/data/admin";
import { ContentForm } from "../../_components/content-form";

export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ entity: string; id: string }> }) {
  const session = await requireAdminPage();
  const { entity, id } = await params;
  if (!isEntityKey(entity)) notFound();
  const doc = await getContent(entity, id);
  if (!doc) notFound();
  const config = ENTITIES[entity];
  const mediaTarget = entity === "projects" ? "projects.screenshots" : entity === "ai-lab" ? "ai-lab.media" : null;
  const images = mediaTarget ? ((await getImages(mediaTarget, id)) ?? []) : [];
  const cloudName = getCloudinaryConfig()?.cloudName ?? null;
  const api = `/api/admin/content/${entity}/${id}`;
  return (
    <>
      <h1>Edit {config.singular}</h1>
      <p className="muted">Last updated {doc.updatedAt ?? "unknown"}. Changes to published content go live when saved.</p>
      <ContentForm
        key={doc.updatedAt ?? id}
        fields={config.fields}
        initial={doc.values}
        csrfToken={session.csrfToken}
        saveUrl={api}
        saveMethod="PATCH"
        status={doc.status}
        statusUrl={`${api}/status`}
        deleteUrl={api}
        previewHref={adminHref(`preview/${entity}/${id}`)}
        listHref={adminHref(entity)}
        noun={config.singular}
      />
      {mediaTarget && <ImageManager target={mediaTarget} id={id} initial={images} csrfToken={session.csrfToken} cloudName={cloudName} />}
    </>
  );
}
