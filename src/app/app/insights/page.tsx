import type { Metadata } from "next";
import { Suspense } from "react";
import { SparklesIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { InsightsView } from "./insights-view";

export const metadata: Metadata = { title: "AI Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeader
        title="AI Insights"
        icon={SparklesIcon}
        description="Automatic forecast selection, data checks, safety stock for a service level, stockout-risk simulation and capacity levelling, turned into ranked advice. Runs in the app; every number links to its calculation."
      />
      <Suspense fallback={<TableSkeleton />}>
        <InsightsSection />
      </Suspense>
    </>
  );
}

async function InsightsSection() {
  const data = await loadPlanningData();
  if (plannedProducts(data).length === 0) return <PlanningEmpty hasProducts={data.products.length > 0} />;
  return <InsightsView data={data} />;
}
