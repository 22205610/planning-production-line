import type { Metadata } from "next";
import { Suspense } from "react";
import { WarehouseIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { findModule } from "@/config/navigation";
import { getDemo } from "@/lib/data/demo";
import { InventoryView } from "@/app/app/inventory/inventory-view";

export const metadata: Metadata = { title: "Inventory" };

export default function Page() {
  return (
    <>
      <PageHeader title="Inventory" icon={WarehouseIcon} description={findModule("inventory")?.description} />
      <Suspense fallback={<TableSkeleton />}>
        <Section />
      </Suspense>
    </>
  );
}

async function Section() {
  const d = await getDemo();
  return <InventoryView products={d.products} transactions={d.transactions} reservations={d.reservations} orders={d.orders.map((o) => ({ id: o.id, order_no: o.order_no }))} today={d.today} thisWeek={d.planning.firstWeek} />;
}
