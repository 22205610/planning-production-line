import type { Metadata } from "next";
import { Suspense } from "react";
import { WalletIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { CostAnalysisView } from "./cost-analysis-view";

export const metadata: Metadata = { title: "Cost Analysis" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Cost Analysis"
        icon={WalletIcon}
        description="Every lot-sizing method on the same forecast, compared on setup, holding and production cost."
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
  return <CostAnalysisView data={data} />;
}
