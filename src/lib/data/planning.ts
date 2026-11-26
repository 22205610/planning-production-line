import "server-only";
import { connection } from "next/server";
import { mondayOf, toIsoDate } from "@/lib/dates";
import type { PlanningData } from "@/lib/planning/model";
import { stockPosition } from "@/lib/planning/shop-floor";
import { getPlanningData } from "./master-data";
import { getInventoryTransactions, getReservations } from "./shop-floor";

/**
 * Loads planning data and fixes the first planning week (Monday of the current week, UTC).
 * Planning starts from the stock that is free to use today:
 *   available = opening stock + receipts − issues ± adjustments − open reservations
 * (never below 0), which replaces the product's opening stock in every calculation.
 */
export async function loadPlanningData(): Promise<PlanningData> {
  const [data, transactions, reservations] = await Promise.all([getPlanningData(), getInventoryTransactions(), getReservations()]);
  await connection(); // the date below is request-time data
  const now = new Date();
  const firstWeek = toIsoDate(mondayOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))));

  const products = data.products.map((p) => {
    const tx = transactions.filter((t) => t.product_id === p.id);
    const reserved = reservations.filter((r) => r.product_id === p.id && !r.released).reduce((s, r) => s + r.quantity, 0);
    if (tx.length === 0 && reserved === 0) return p;
    return { ...p, opening_stock: Math.max(0, stockPosition(p.opening_stock, tx, reserved).available) };
  });
  return { ...data, products, firstWeek };
}
