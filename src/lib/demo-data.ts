import { addWeeks, mondayOf, toIsoDate } from "@/lib/dates";
import type { PlanningData } from "@/lib/planning/model";
import { finishDate, processingMinutes, stockPosition, unitsToStart } from "@/lib/planning/shop-floor";
import { buildSampleWorkspace } from "@/lib/sample-data";
import {
  DEFAULT_SETTINGS,
  type Batch,
  type InventoryTransactionRow,
  type Product,
  type ProductionOrder,
  type Reservation,
} from "@/lib/types";

/*
 * The public demo workspace: the sample office-furniture factory plus a few production
 * orders, batches, stock movements and a reservation, all dated relative to today so the
 * demo always looks current. Nothing here touches the database.
 */

const id = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export type DemoWorkspace = {
  /** Planning input; opening stock already reflects movements and reservations */
  planning: PlanningData;
  /** Products as entered (opening stock before movements), for the Inventory page */
  products: Product[];
  orders: ProductionOrder[];
  batches: Batch[];
  transactions: InventoryTransactionRow[];
  reservations: Reservation[];
  today: string;
};

export function buildDemoWorkspace(now: Date): DemoWorkspace {
  const todayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const today = toIsoDate(todayDate);
  const monday = mondayOf(todayDate);
  const week = (offset: number) => toIsoDate(addWeeks(monday, offset));
  const at = (offset: number, day: number, hour: number) =>
    new Date(addWeeks(monday, offset).getTime() + day * 86400000 + hour * 3600000).toISOString();

  const sample = buildSampleWorkspace(now);
  const createdAt = at(-60, 0, 9);

  const products: Product[] = sample.products.map((p, i) => ({
    ...p,
    id: id(1 + i),
    notes: p.notes,
    created_at: createdAt,
    updated_at: createdAt,
  })) as Product[];
  const pid = new Map(products.map((p) => [p.code, p.id]));
  const workStations = sample.workStations.map((w, i) => ({ ...w, id: id(101 + i) }));
  const wid = new Map(workStations.map((w) => [w.name, w.id]));
  const routings = sample.routings.map((r, i) => ({
    id: id(301 + i),
    product_id: pid.get(r.product)!,
    work_station_id: wid.get(r.station)!,
    sequence: r.sequence,
    setup_time_min: r.setup,
    standard_cycle_time_min: r.cycle,
  }));

  // Production orders with realistic progress
  const orderSpecs = [
    { no: "PO-0001", product: "OC-200", station: "Assembly", required: 140, start: -2, status: "completed" as const },
    { no: "PO-0002", product: "EC-100", station: "Assembly", required: 60, start: -1, status: "in_progress" as const },
    { no: "PO-0003", product: "BR-10", station: "Upholstery", required: 180, start: -1, status: "in_progress" as const },
    { no: "PO-0004", product: "SA-10", station: "Cutting & Sewing", required: 200, start: 0, status: "released" as const },
  ];
  const orders: ProductionOrder[] = orderSpecs.map((o, i) => {
    const product = products.find((p) => p.code === o.product)!;
    const station = workStations.find((w) => w.name === o.station)!;
    const routing = routings.find((r) => r.product_id === product.id && r.work_station_id === station.id)!;
    const toStart = unitsToStart(o.required, product.expected_scrap_rate);
    const minutes = processingMinutes(toStart, station.stations_available, routing.setup_time_min, routing.standard_cycle_time_min);
    return {
      id: id(401 + i),
      order_no: o.no,
      product_id: product.id,
      work_station_id: station.id,
      units_required: o.required,
      expected_scrap_rate: product.expected_scrap_rate,
      units_to_start: toStart,
      start_date: week(o.start),
      queue_time_min: 30,
      status: o.status,
      planned_finish: `${finishDate(week(o.start), minutes + 30, station).finishDate}T00:00:00Z`,
      notes: "Demo order.",
      created_at: at(o.start - 1, 4, 10),
    };
  });

  const batch = (n: number, order: number, weekOffset: number, day: number, b: Omit<Batch, "id" | "order_id" | "work_station_id" | "started_at" | "finished_at" | "notes"> & { minutes: number | null }) => ({
    id: id(501 + n),
    order_id: orders[order].id,
    work_station_id: orders[order].work_station_id,
    started_at: at(weekOffset, day, 8),
    finished_at: b.minutes === null ? null : at(weekOffset, day, 8 + b.minutes / 60),
    setup_time_min: b.setup_time_min,
    units_started: b.units_started,
    units_produced: b.units_produced,
    defective: b.defective,
    second_pass: b.second_pass,
    scrapped: b.scrapped,
    notes: null,
  });
  // Durations = setup + units produced × roughly the standard cycle time, so measured and
  // standard cycle times agree (one station per batch).
  const batches: Batch[] = [
    batch(0, 0, -2, 0, { minutes: 535, setup_time_min: 45, units_started: 74, units_produced: 74, defective: 4, second_pass: 3, scrapped: 1 }),
    batch(1, 0, -2, 1, { minutes: 487, setup_time_min: 45, units_started: 69, units_produced: 69, defective: 3, second_pass: 2, scrapped: 1 }),
    batch(2, 1, -1, 1, { minutes: 410, setup_time_min: 60, units_started: 40, units_produced: 38, defective: 2, second_pass: 1, scrapped: 0 }),
    batch(3, 2, -1, 2, { minutes: 563, setup_time_min: 20, units_started: 120, units_produced: 118, defective: 6, second_pass: 3, scrapped: 2 }),
    batch(4, 2, 0, 0, { minutes: null, setup_time_min: 20, units_started: 40, units_produced: 0, defective: 0, second_pass: 0, scrapped: 0 }),
  ];

  const tx = (n: number, code: string, weekOffset: number, type: InventoryTransactionRow["type"], quantity: number, reference: string) => ({
    id: id(601 + n),
    product_id: pid.get(code)!,
    occurred_on: toIsoDate(new Date(addWeeks(monday, weekOffset).getTime() + 2 * 86400000)),
    type,
    quantity,
    reference,
    note: null,
    created_at: at(weekOffset, 2, 12),
  });
  const transactions: InventoryTransactionRow[] = [
    tx(0, "OC-200", -2, "receipt", 141, "PO-0001"),
    tx(1, "OC-200", -2, "issue", 130, "Shipment SO-1042"),
    tx(2, "CS-1", -3, "receipt", 1000, "Supplier delivery DN-5521"),
    tx(3, "CS-1", -2, "issue", 700, "Used on PO-0001"),
    tx(4, "FA-1", -1, "receipt", 400, "Supplier delivery DN-5580"),
    tx(5, "FA-1", -1, "issue", 350, "Used on PO-0003"),
    tx(6, "GC-1", -1, "adjustment", -6, "Cycle count"),
  ];
  const reservations: Reservation[] = [
    { id: id(701), product_id: pid.get("GC-1")!, order_id: orders[1].id, quantity: 40, released: false, created_at: at(-1, 1, 9) },
  ];

  // Planning starts from available stock, exactly as in the signed-in app.
  const planningProducts = products.map((p) => {
    const own = transactions.filter((t) => t.product_id === p.id);
    const reserved = reservations.filter((r) => r.product_id === p.id && !r.released).reduce((s, r) => s + r.quantity, 0);
    return own.length || reserved ? { ...p, opening_stock: Math.max(0, stockPosition(p.opening_stock, own, reserved).available) } : p;
  });

  return {
    planning: {
      products: planningProducts,
      bom: sample.bom.map((b, i) => ({ id: id(201 + i), parent_id: pid.get(b.parent)!, component_id: pid.get(b.component)!, qty_per_unit: b.qty })),
      demand: sample.demand.map((d, i) => ({ id: id(1001 + i), product_id: pid.get(d.product)!, period_start: d.week, quantity: d.quantity })),
      workStations,
      routings,
      settings: DEFAULT_SETTINGS,
      firstWeek: week(0),
    },
    products,
    orders,
    batches,
    transactions,
    reservations,
    today,
  };
}
