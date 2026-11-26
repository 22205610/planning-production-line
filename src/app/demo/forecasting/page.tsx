import type { Metadata } from "next";
import { Suspense } from "react";
import { TrendingUpIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { ForecastingView } from "@/app/app/forecasting/forecasting-view";

export const metadata: Metadata = { title: "Forecasting" };

export default function Page() {
  return (
    <>
      <PageHeader title="Forecasting" icon={TrendingUpIcon} description={findModule("forecasting")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <ForecastingView data={d.planning} />;
}
