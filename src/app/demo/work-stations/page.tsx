import type { Metadata } from "next";
import { Suspense } from "react";
import { FactoryIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { WorkStationsView } from "@/app/app/work-stations/work-stations-view";

export const metadata: Metadata = { title: "Work Stations" };

export default function Page() {
  return (
    <>
      <PageHeader title="Work Stations" icon={FactoryIcon} description={findModule("work-stations")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <WorkStationsView stations={d.planning.workStations} routings={d.planning.routings} products={d.planning.products} />;
}
