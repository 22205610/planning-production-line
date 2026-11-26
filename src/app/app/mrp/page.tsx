import type { Metadata } from "next";
import { Suspense } from "react";
import { BoxesIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { MrpView } from "./mrp-view";

export const metadata: Metadata = { title: "MRP Explosion" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="MRP Explosion"
        icon={BoxesIcon}
        description="Turns product plans into requirements for every component, level by level, offset by each item's lead time."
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
  return <MrpView data={data} />;
}
