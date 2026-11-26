import type { Metadata } from "next";
import { Suspense } from "react";
import { ClipboardListIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { OrdersView } from "@/app/app/orders/orders-view";

export const metadata: Metadata = { title: "Production Orders" };

export default function Page() {
  return (
    <>
      <PageHeader title="Production Orders" icon={ClipboardListIcon} description={findModule("orders")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <OrdersView data={d.planning} orders={d.orders} batches={d.batches} today={d.today} />;
}
