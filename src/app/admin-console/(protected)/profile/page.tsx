import { adminHref } from "@/lib/auth/paths";
import { getCloudinaryConfig } from "@/lib/media/cloudinary";
import { getImages } from "@/lib/data/admin-media";
import { ImageManager } from "../_components/image-manager";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { PROFILE_FIELDS } from "@/lib/cms/entities";
import { getProfile } from "@/lib/data/admin";
import { ContentForm } from "../_components/content-form";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await requireAdminPage();
  const doc = await getProfile();
  const avatar = doc ? ((await getImages("profile.avatar")) ?? []) : [];
  const cloudName = getCloudinaryConfig()?.cloudName ?? null;
  return (
    <>
      <h1>Profile</h1>
      <p className="muted">{doc ? "Edit the public profile." : "No profile yet. Saving creates it as a draft."}</p>
      <ContentForm
        key={doc?.updatedAt ?? "new"}
        fields={PROFILE_FIELDS}
        initial={doc?.values ?? {}}
        csrfToken={session.csrfToken}
        saveUrl="/api/admin/content/profile"
        saveMethod="PUT"
        {...(doc ? { status: doc.status, statusUrl: "/api/admin/content/profile/status", previewHref: adminHref("preview/profile") } : {})}
        listHref={adminHref()}
        noun="profile"
      />
      {doc && <ImageManager target="profile.avatar" initial={avatar} csrfToken={session.csrfToken} cloudName={cloudName} />}
    </>
  );
}
