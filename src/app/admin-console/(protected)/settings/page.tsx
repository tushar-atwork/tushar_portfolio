import { requireAdminPage } from "@/lib/auth/require-admin";
import { getCloudinaryConfig } from "@/lib/media/cloudinary";
import { getImages } from "@/lib/data/admin-media";
import { AudioManager } from "../_components/audio-manager";
import { ImageManager } from "../_components/image-manager";
import { getSettings } from "@/lib/data/admin";
import { SettingsForm } from "../_components/settings-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requireAdminPage();
  const settings = await getSettings();
  const og = settings ? ((await getImages("settings.og")) ?? []) : [];
  const cloudName = getCloudinaryConfig()?.cloudName ?? null;
  if (!settings) {
    return (
      <>
        <h1>Settings</h1>
        <p role="alert">Settings are not initialised. Run <code>npm run db:setup -- --seed</code>.</p>
      </>
    );
  }
  return (
    <>
      <h1>Site &amp; display</h1>
      <SettingsForm
        csrfToken={session.csrfToken}
        initial={settings as unknown as React.ComponentProps<typeof SettingsForm>["initial"]}
      />
      <AudioManager initial={settings.audio} csrfToken={session.csrfToken} cloudName={cloudName} />
      <ImageManager target="settings.og" initial={og} csrfToken={session.csrfToken} cloudName={cloudName} />
    </>
  );
}
