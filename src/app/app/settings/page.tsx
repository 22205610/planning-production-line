import type { Metadata } from "next";
import { Suspense } from "react";
import { CogIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { requireUser } from "@/lib/auth/dal";
import { getSettings } from "@/lib/data/master-data";
import { SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Settings"
        icon={CogIcon}
        description="Your profile and the planning conventions every calculation uses. Results always show which conventions were applied."
      />
      <Suspense fallback={<TableSkeleton toolbar={false} rows={4} />}>
        <SettingsSection />
      </Suspense>
    </>
  );
}

async function SettingsSection() {
  const [user, settings] = await Promise.all([requireUser(), getSettings()]);
  return <SettingsView user={user} settings={settings} />;
}
