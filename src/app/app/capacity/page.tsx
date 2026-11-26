import type { Metadata } from "next";
import { Suspense } from "react";
import { GaugeIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { CapacityView } from "./capacity-view";

export const metadata: Metadata = { title: "Capacity (CRP)" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Capacity (CRP)"
        icon={GaugeIcon}
        description="Load on each work station per week from the planned orders, compared with the time available."
      />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const data = await loadPlanningData();
  if (plannedProducts(data).length === 0) return <PlanningEmpty hasProducts={data.products.length > 0} />;
  return <CapacityView data={data} />;
}
