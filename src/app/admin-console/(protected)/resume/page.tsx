import { requireAdminPage } from "@/lib/auth/require-admin";
import { getResumeInfo, resumeHref } from "@/lib/data/private-docs";
import { ResumeManager } from "../_components/resume-manager";

export const dynamic = "force-dynamic";

export default async function ResumePage() {
  const session = await requireAdminPage();
  const [info, href] = await Promise.all([getResumeInfo(), resumeHref()]);
  return (
    <>
      <h1>Resume</h1>
      <p className="muted">The file behind every “Download resume” button. Only you can change it.</p>
      <ResumeManager info={info} href={href} csrfToken={session.csrfToken} />
    </>
  );
}
