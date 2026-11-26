import type { Metadata } from "next";
import { Suspense } from "react";
import { SparklesIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { InsightsView } from "@/app/app/insights/insights-view";

export const metadata: Metadata = { title: "AI Insights" };

export default function Page() {
  return (
    <>
      <PageHeader title="AI Insights" icon={SparklesIcon} description={findModule("insights")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <InsightsView data={d.planning} />;
}
