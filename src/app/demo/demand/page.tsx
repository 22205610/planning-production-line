import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartLineIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { DemandView } from "@/app/app/demand/demand-view";

export const metadata: Metadata = { title: "Demand Data" };

export default function Page() {
  return (
    <>
      <PageHeader title="Demand Data" icon={ChartLineIcon} description={findModule("demand")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <DemandView products={d.planning.products} demand={d.planning.demand} />;
}
