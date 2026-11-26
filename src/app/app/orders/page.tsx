import type { Metadata } from "next";
import { Suspense } from "react";
import { ClipboardListIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { loadPlanningData } from "@/lib/data/planning";
import { getBatches, getProductionOrders } from "@/lib/data/shop-floor";
import { OrdersView } from "./orders-view";

export const metadata: Metadata = { title: "Production Orders" };

export default function OrdersPage() {
  return (
    <>
      <PageHeader
        title="Production Orders"
        icon={ClipboardListIcon}
        description="Orders on the shop floor: how many units to start, what is in production, in the queue and finished, and when each order will be done."
      />
      <Suspense fallback={<TableSkeleton />}>
        <OrdersSection />
      </Suspense>
    </>
  );
}

async function OrdersSection() {
  const [data, orders, batches] = await Promise.all([loadPlanningData(), getProductionOrders(), getBatches()]);
  const today = new Date().toISOString().slice(0, 10);
  return <OrdersView data={data} orders={orders} batches={batches} today={today} />;
}
