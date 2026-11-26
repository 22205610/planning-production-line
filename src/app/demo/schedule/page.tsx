import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarRangeIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { ScheduleView } from "@/app/app/schedule/schedule-view";

export const metadata: Metadata = { title: "Production Schedule" };

export default function Page() {
  return (
    <>
      <PageHeader title="Production Schedule" icon={CalendarRangeIcon} description={findModule("schedule")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <ScheduleView data={d.planning} />;
}
