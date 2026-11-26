import type { Metadata } from "next";
import { Suspense } from "react";
import { WarehouseIcon } from "lucide-react";
import { connection } from "next/server";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/data/table-skeleton";
import { getProducts } from "@/lib/data/master-data";
import { getInventoryTransactions, getProductionOrders, getReservations } from "@/lib/data/shop-floor";
import { mondayOf, toIsoDate } from "@/lib/dates";
import { InventoryView } from "./inventory-view";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return (
    <>
      <PageHeader
        title="Inventory"
        icon={WarehouseIcon}
        description="Stock movements and positions. Planning starts from the available stock shown here: on hand minus reserved."
      />
      <Suspense fallback={<TableSkeleton />}>
        <InventorySection />
      </Suspense>
    </>
  );
}

async function InventorySection() {
  const [products, transactions, reservations, orders] = await Promise.all([
    getProducts(),
    getInventoryTransactions(),
    getReservations(),
    getProductionOrders(),
  ]);
  await connection();
  const now = new Date();
  const today = toIsoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
  const thisWeek = toIsoDate(mondayOf(new Date(`${today}T00:00:00Z`)));
  return (
    <InventoryView
      products={products}
      transactions={transactions}
      reservations={reservations}
      orders={orders.map((o) => ({ id: o.id, order_no: o.order_no }))}
      today={today}
      thisWeek={thisWeek}
    />
  );
}
