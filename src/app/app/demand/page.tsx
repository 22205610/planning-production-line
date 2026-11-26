import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartLineIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getDemandHistory, getProducts } from "@/lib/data/master-data";
import { DemandView } from "./demand-view";

export const metadata: Metadata = { title: "Demand Data" };

export default function DemandPage() {
  return (
    <>
      <PageHeader
        title="Demand Data"
        icon={ChartLineIcon}
        description="Weekly demand history for each product. Forecasting learns from this history, so complete and correct weeks give better plans."
      />
      <Suspense fallback={<TableSkeleton />}>
        <DemandSection />
      </Suspense>
    </>
  );
}

async function DemandSection() {
  const [products, demand] = await Promise.all([getProducts(), getDemandHistory()]);
  return <DemandView products={products} demand={demand} />;
}
