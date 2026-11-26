import type { Metadata } from "next";
import { Suspense } from "react";
import { TrendingUpIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { ForecastingView } from "./forecasting-view";

export const metadata: Metadata = { title: "Forecasting" };

export default function ForecastingPage() {
  return (
    <>
      <PageHeader
        title="Forecasting"
        icon={TrendingUpIcon}
        description="Forecasts weekly demand from history. Each method is tested on the newest weeks it has not seen, and the most accurate one can be picked automatically."
      />
      <Suspense fallback={<TableSkeleton />}>
        <ForecastingSection />
      </Suspense>
    </>
  );
}

async function ForecastingSection() {
  const data = await loadPlanningData();
  if (plannedProducts(data).length === 0) return <PlanningEmpty hasProducts={data.products.length > 0} />;
  return <ForecastingView data={data} />;
}
