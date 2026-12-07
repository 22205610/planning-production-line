"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type ActionState, dbErrorMessage, formText, ok, validationFailed } from "@/lib/actions/result";
import { batchSchema, inventoryTransactionSchema, productionOrderSchema, reservationSchema } from "@/lib/validation/master-data";
import { finishDate, processingMinutes, unitsToStart } from "@/lib/planning/shop-floor";

const optionalId = z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v));

function entries(formData: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, formText(formData, k)]));
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Next free number in the PO-0001 sequence. */
async function nextOrderNumbers(supabase: Supabase, count: number): Promise<string[]> {
  const { data } = await supabase.from("production_orders").select("order_no").like("order_no", "PO-%");
  const max = (data ?? []).reduce((m, r) => {
    const n = /^PO-(\d+)$/.exec(r.order_no as string)?.[1];
    return n ? Math.max(m, Number(n)) : m;
  }, 0);
  return Array.from({ length: count }, (_, i) => `PO-${String(max + i + 1).padStart(4, "0")}`);
}

/** Planned finish from the routing at the order's station (PLAN.md 4.9), or null when not enough is known. */
async function plannedFinish(
  supabase: Supabase,
  order: { product_id: string; work_station_id: string | null; start_date: string | null; units: number; queue_time_min: number },
): Promise<string | null> {
  if (!order.work_station_id || !order.start_date) return null;
  const [{ data: station }, { data: routing }] = await Promise.all([
    supabase
      .from("work_stations")
      .select("stations_available, shift_min, breaks_min, maintenance_min, working_days_per_week")
      .eq("id", order.work_station_id)
      .maybeSingle(),
    supabase
      .from("routings")
      .select("setup_time_min, standard_cycle_time_min")
      .eq("product_id", order.product_id)
      .eq("work_station_id", order.work_station_id)
      .maybeSingle(),
  ]);
  if (!station || !routing) return null;
  const minutes =
    order.queue_time_min +
    processingMinutes(order.units, station.stations_available, Number(routing.setup_time_min), Number(routing.standard_cycle_time_min));
  return `${finishDate(order.start_date, minutes, station).finishDate}T00:00:00Z`;
}

// ---------------------------------------------------------------------------
// Production orders

export async function saveProductionOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = productionOrderSchema.safeParse(
    entries(formData, ["order_no", "product_id", "work_station_id", "units_required", "expected_scrap_rate", "start_date", "queue_time_min", "status", "notes"]),
  );
  if (!id.success) return { status: "error", message: "That order could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const supabase = await createClient();
  const values = { ...parsed.data };
  if (values.expected_scrap_rate === null) {
    const { data: product } = await supabase.from("products").select("expected_scrap_rate").eq("id", values.product_id).maybeSingle();
    values.expected_scrap_rate = Number(product?.expected_scrap_rate ?? 0);
  }
  if (!values.order_no) values.order_no = (await nextOrderNumbers(supabase, 1))[0];
  const planned_finish = await plannedFinish(supabase, {
    product_id: values.product_id,
    work_station_id: values.work_station_id,
    start_date: values.start_date,
    units: unitsToStart(values.units_required, values.expected_scrap_rate!),
    queue_time_min: values.queue_time_min,
  });

  const row = { ...values, planned_finish };
  const { error } = id.data
    ? await supabase.from("production_orders").update(row).eq("id", id.data).select("id").single()
    : await supabase.from("production_orders").insert(row).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error, { unique: `Order number ${values.order_no} is already used.` }) };
  refresh();
  return ok(id.data ? `Saved ${values.order_no}.` : `Created ${values.order_no}.`);
}

const validId = (id: unknown) => z.uuid().safeParse(id).success;
const notFound: ActionState = { status: "error", message: "That record could not be found." };

export async function deleteProductionOrder(id: string): Promise<ActionState> {
  await requireUser();
  if (!validId(id)) return notFound;
  const supabase = await createClient();
  const { error, count } = await supabase.from("production_orders").delete({ count: "exact" }).eq("id", id);
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (count === 0) return { status: "error", message: "That order no longer exists." };
  refresh();
  return ok("Order deleted with its batches.");
}

const planRowsSchema = z
  .array(
    z.object({
      product_id: z.uuid(),
      start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      units_required: z.number().int().positive(),
      work_station_id: z.uuid().nullable(),
    }),
  )
  .min(1, "Choose at least one planned order.")
  .max(200);

/** Creates production orders from planned order releases chosen on the Orders page. */
export async function createOrdersFromPlan(rows: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = planRowsSchema.safeParse(rows);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "The planned orders are not valid." };
  const supabase = await createClient();
  const { data: products } = await supabase.from("products").select("id, expected_scrap_rate");
  const scrap = new Map((products ?? []).map((p) => [p.id as string, Number(p.expected_scrap_rate)]));
  const numbers = await nextOrderNumbers(supabase, parsed.data.length);
  const inserts = [];
  for (const [i, r] of parsed.data.entries()) {
    const rate = scrap.get(r.product_id) ?? 0;
    inserts.push({
      order_no: numbers[i],
      product_id: r.product_id,
      work_station_id: r.work_station_id,
      units_required: r.units_required,
      expected_scrap_rate: rate,
      start_date: r.start_date,
      status: "released",
      queue_time_min: 0,
      planned_finish: await plannedFinish(supabase, {
        ...r,
        units: unitsToStart(r.units_required, rate),
        queue_time_min: 0,
      }),
      notes: "Created from the MRP plan.",
    });
  }
  const { error } = await supabase.from("production_orders").insert(inserts);
  if (error) return { status: "error", message: dbErrorMessage(error) };
  refresh();
  return ok(`Created ${inserts.length} production order${inserts.length === 1 ? "" : "s"}: ${numbers[0]}${inserts.length > 1 ? ` – ${numbers[numbers.length - 1]}` : ""}.`);
}

// ---------------------------------------------------------------------------
// Batches

export async function saveBatch(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = batchSchema.safeParse(
    entries(formData, [
      "order_id",
      "work_station_id",
      "started_at",
      "finished_at",
      "tz_offset",
      "setup_time_min",
      "units_started",
      "units_produced",
      "defective",
      "second_pass",
      "scrapped",
      "notes",
    ]),
  );
  if (!id.success) return { status: "error", message: "That batch could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const supabase = await createClient();
  const { error } = id.data
    ? await supabase.from("batches").update(parsed.data).eq("id", id.data).select("id").single()
    : await supabase.from("batches").insert(parsed.data).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error) };

  // Recording work on a planned or released order moves it to "in progress".
  await supabase
    .from("production_orders")
    .update({ status: "in_progress" })
    .eq("id", parsed.data.order_id)
    .in("status", ["planned", "released"]);
  refresh();
  return ok(id.data ? "Batch saved." : "Batch recorded.");
}

export async function deleteBatch(id: string): Promise<ActionState> {
  await requireUser();
  if (!validId(id)) return notFound;
  const supabase = await createClient();
  const { error, count } = await supabase.from("batches").delete({ count: "exact" }).eq("id", id);
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (count === 0) return { status: "error", message: "That batch no longer exists." };
  refresh();
  return ok("Batch deleted.");
}

// ---------------------------------------------------------------------------
// Inventory

export async function saveInventoryTransaction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = inventoryTransactionSchema.safeParse(entries(formData, ["product_id", "occurred_on", "type", "quantity", "reference", "note"]));
  if (!parsed.success) return validationFailed(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_transactions").insert(parsed.data).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error) };
  refresh();
  const label = { receipt: "Receipt", issue: "Issue", adjustment: "Adjustment" }[parsed.data.type];
  return ok(`${label} of ${Math.abs(parsed.data.quantity)} recorded.`);
}

export async function deleteInventoryTransaction(id: string): Promise<ActionState> {
  await requireUser();
  if (!validId(id)) return notFound;
  const supabase = await createClient();
  const { error, count } = await supabase.from("inventory_transactions").delete({ count: "exact" }).eq("id", id);
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (count === 0) return { status: "error", message: "That movement no longer exists." };
  refresh();
  return ok("Movement deleted.");
}

export async function saveReservation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = reservationSchema.safeParse(entries(formData, ["product_id", "order_id", "quantity"]));
  if (!parsed.success) return validationFailed(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("reservations").insert(parsed.data).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error) };
  refresh();
  return ok(`Reserved ${parsed.data.quantity} units.`);
}

export async function setReservationReleased(id: string, released: boolean): Promise<ActionState> {
  await requireUser();
  if (!validId(id) || typeof released !== "boolean") return notFound;
  const supabase = await createClient();
  const { error } = await supabase.from("reservations").update({ released }).eq("id", id).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error) };
  refresh();
  return ok(released ? "Reservation released." : "Reservation restored.");
}
