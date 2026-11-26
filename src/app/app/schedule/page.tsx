import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarRangeIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { PlanningEmpty } from "@/components/planning/planning-empty";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { ScheduleView } from "./schedule-view";

export const metadata: Metadata = { title: "Production Schedule" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Production Schedule"
        icon={CalendarRangeIcon}
        description="Weekly production plans for each product. Gross requirements come from the forecast; choose a lot-sizing method to see orders, stock and costs."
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
  return <ScheduleView data={data} />;
}
