import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { Batch, InventoryTransactionRow, ProductionOrder, Reservation } from "@/lib/types";

const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

async function readAll<T>(table: string, select: string, order: string, map: (row: Record<string, unknown>) => T): Promise<T[]> {
  await requireUser();
  const supabase = await createClient();
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(select).order(order).range(from, from + 999);
    if (error) throw new Error(`Could not load ${table}: ${error.message}`);
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]).map(map));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export const getProductionOrders = cache(() =>
  readAll<ProductionOrder>(
    "production_orders",
    "id, order_no, product_id, work_station_id, units_required, expected_scrap_rate, units_to_start, start_date, queue_time_min, status, planned_finish, notes, created_at",
    "created_at",
    (r) => ({ ...(r as unknown as ProductionOrder), expected_scrap_rate: num(r.expected_scrap_rate) }),
  ),
);

export const getBatches = cache(() =>
  readAll<Batch>(
    "batches",
    "id, order_id, work_station_id, started_at, finished_at, setup_time_min, units_started, units_produced, defective, second_pass, scrapped, notes",
    "started_at",
    (r) => ({ ...(r as unknown as Batch), setup_time_min: num(r.setup_time_min) }),
  ),
);

export const getInventoryTransactions = cache(() =>
  readAll<InventoryTransactionRow>(
    "inventory_transactions",
    "id, product_id, occurred_on, type, quantity, reference, note, created_at",
    "occurred_on",
    (r) => r as unknown as InventoryTransactionRow,
  ),
);

export const getReservations = cache(() =>
  readAll<Reservation>("reservations", "id, product_id, order_id, quantity, released, created_at", "created_at", (r) => r as unknown as Reservation),
);
