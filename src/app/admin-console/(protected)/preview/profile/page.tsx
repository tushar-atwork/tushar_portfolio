import Link from "next/link";
import { notFound } from "next/navigation";
import { adminHref } from "@/lib/auth/paths";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { PROFILE_FIELDS } from "@/lib/cms/entities";
import { getProfile } from "@/lib/data/admin";
import { Preview } from "../../_components/preview";

export const dynamic = "force-dynamic";

export default async function ProfilePreviewPage() {
  await requireAdminPage();
  const doc = await getProfile();
  if (!doc) notFound();
  return (
    <>
      <p><Link href={adminHref("profile")}>Back to editor</Link></p>
      <Preview fields={PROFILE_FIELDS} values={doc.values} status={doc.status} title={String(doc.values.name ?? "Profile")} />
    </>
  );
}
