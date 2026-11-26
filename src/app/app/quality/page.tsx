import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheckIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getProducts, getRoutings } from "@/lib/data/master-data";
import { getBatches, getProductionOrders } from "@/lib/data/shop-floor";
import { QualityView } from "./quality-view";

export const metadata: Metadata = { title: "Quality" };

export default function QualityPage() {
  return (
    <>
      <PageHeader
        title="Quality"
        icon={ShieldCheckIcon}
        description="Conformance from recorded batches: defects, rework, scrap and first-pass yield, with the measured scrap rate and cycle time for each product."
      />
      <Suspense fallback={<TableSkeleton />}>
        <QualitySection />
      </Suspense>
    </>
  );
}

async function QualitySection() {
  const [products, orders, batches, routings] = await Promise.all([getProducts(), getProductionOrders(), getBatches(), getRoutings()]);
  return <QualityView products={products} orders={orders} batches={batches} routings={routings} />;
}
