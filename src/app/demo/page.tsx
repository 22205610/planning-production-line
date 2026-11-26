import type { Metadata } from "next";
import { Suspense } from "react";
import { LayoutDashboardIcon } from "lucide-react";
import { DashboardOverview } from "@/components/app/dashboard-overview";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getDemo } from "@/lib/data/demo";
import { DemoTour } from "./demo-tour";

export const metadata: Metadata = { title: "Dashboard" };

export default function DemoDashboard() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        icon={LayoutDashboardIcon}
        description="A sample office-furniture factory: 2 chairs, 4 components, 3 raw materials, 3 work stations and a year of weekly demand. Everything below is calculated live."
      />
      <Suspense fallback={<TableSkeleton />}>
        <Overview />
      </Suspense>
      <DemoTour />
    </>
  );
}

async function Overview() {
  const d = await getDemo();
  return <DashboardOverview data={d.planning} />;
}
