import type { Metadata } from "next";
import { Suspense } from "react";
import { FactoryIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getProducts, getRoutings, getWorkStations } from "@/lib/data/master-data";
import { WorkStationsView } from "./work-stations-view";

export const metadata: Metadata = { title: "Work Stations" };

export default function WorkStationsPage() {
  return (
    <>
      <PageHeader
        title="Work Stations"
        icon={FactoryIcon}
        description="Where products are made, how much time each station has, and how long each product takes there. Capacity planning compares this time with the load from your plans."
      />
      <Suspense fallback={<TableSkeleton />}>
        <WorkStationsSection />
      </Suspense>
    </>
  );
}

async function WorkStationsSection() {
  const [stations, routings, products] = await Promise.all([getWorkStations(), getRoutings(), getProducts()]);
  return <WorkStationsView stations={stations} routings={routings} products={products} />;
}
