import type { Metadata } from "next";
import { Suspense } from "react";
import { GaugeIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { CapacityView } from "@/app/app/capacity/capacity-view";

export const metadata: Metadata = { title: "Capacity (CRP)" };

export default function Page() {
  return (
    <>
      <PageHeader title="Capacity (CRP)" icon={GaugeIcon} description={findModule("capacity")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <CapacityView data={d.planning} />;
}
