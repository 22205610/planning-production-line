import type { Metadata } from "next";
import { Suspense } from "react";
import { WalletIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { CostAnalysisView } from "@/app/app/cost-analysis/cost-analysis-view";

export const metadata: Metadata = { title: "Cost Analysis" };

export default function Page() {
  return (
    <>
      <PageHeader title="Cost Analysis" icon={WalletIcon} description={findModule("cost-analysis")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <CostAnalysisView data={d.planning} />;
}
