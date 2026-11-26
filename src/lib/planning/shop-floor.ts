import { addWeeks, parseIsoDate, toIsoDate } from "@/lib/dates";
import { availableMinutesPerDay, weeklyCapacityMinutes, type StationTimes } from "./capacity";
import { ceilDiv, dec, toNumber } from "./decimal";

/*
 * Capacity requirements planning, order finish dates, quality, order tracking and
 * inventory (PLAN.md 4.4 – 4.9). Pure functions; all times in minutes.
 */

// ---------------------------------------------------------------------------
// 4.5 Units to start

/** ⌈required ÷ (1 − expected scrap rate)⌉, exact: 100 at 10% → 112, 90 at 10% → 100. */
export function unitsToStart(required: number, expectedScrapRate: number): number {
  if (!Number.isInteger(required) || required < 0) throw new Error("Units required must be a whole number of 0 or more.");
  if (!(expectedScrapRate >= 0 && expectedScrapRate < 0.5)) throw new Error("Expected scrap rate must be at least 0% and below 50%.");
  return ceilDiv(required, dec(1).sub(expectedScrapRate));
}

// ---------------------------------------------------------------------------
// 4.8 Capacity requirements planning

export type CrpStation = StationTimes & { id: string; name: string };
export type CrpRouting = { product_id: string; work_station_id: string; setup_time_min: number; standard_cycle_time_min: number };
export type CrpOrder = { productId: string; week: number; quantity: number };

export type CrpCell = {
  week: number;
  loadMinutes: number;
  capacityMinutes: number;
  utilisation: number; // load ÷ capacity
  status: "ok" | "warning" | "over";
  orders: { productId: string; quantity: number; unitsToStart: number; minutes: number }[];
};

export const UTILISATION_WARNING = 0.85;

/**
 * Load per work station and week:
 *   load = Σ over planned orders in the week [setup time + units to start × cycle time]
 *   capacity = stations × available time per day × working days
 * One setup per order per routing step. All steps of an order are loaded in the order's week.
 */
export function capacityRequirements(
  stations: CrpStation[],
  routings: CrpRouting[],
  orders: CrpOrder[],
  scrapRateByProduct: Record<string, number>,
  horizon: number,
): { station: CrpStation; weeks: CrpCell[] }[] {
  return stations.map((station) => {
    const capacity = weeklyCapacityMinutes(station);
    const steps = routings.filter((r) => r.work_station_id === station.id);
    const weeks: CrpCell[] = Array.from({ length: horizon }, (_, w) => ({
      week: w + 1,
      loadMinutes: 0,
      capacityMinutes: capacity,
      utilisation: 0,
      status: "ok",
      orders: [],
    }));
    for (const order of orders) {
      if (order.quantity <= 0 || order.week < 1 || order.week > horizon) continue;
      for (const step of steps.filter((s) => s.product_id === order.productId)) {
        const start = unitsToStart(order.quantity, scrapRateByProduct[order.productId] ?? 0);
        const minutes = toNumber(dec(step.setup_time_min).add(dec(start).mul(step.standard_cycle_time_min)), 4);
        const cell = weeks[order.week - 1];
        cell.loadMinutes = toNumber(dec(cell.loadMinutes).add(minutes), 4);
        cell.orders.push({ productId: order.productId, quantity: order.quantity, unitsToStart: start, minutes });
      }
    }
    for (const cell of weeks) {
      cell.utilisation = capacity > 0 ? cell.loadMinutes / capacity : 0;
      cell.status = cell.utilisation > 1 ? "over" : cell.utilisation >= UTILISATION_WARNING ? "warning" : "ok";
    }
    return { station, weeks };
  });
}

// ---------------------------------------------------------------------------
// 4.9 Time analysis

/** Setup + ⌈units ÷ stations⌉ × cycle time (identical stations in parallel, each sets up). */
export function processingMinutes(units: number, stations: number, setupMin: number, cycleMin: number): number {
  if (units <= 0) return 0;
  const perStation = Math.ceil(units / stations);
  return toNumber(dec(setupMin).add(dec(perStation).mul(cycleMin)), 4);
}

/**
 * Finish date when `totalMinutes` of work starts on `startDate`, counting only available
 * minutes on working days (Monday onwards; `workingDaysPerWeek` = 5 means Mon–Fri).
 */
export function finishDate(
  startDate: string,
  totalMinutes: number,
  station: Pick<StationTimes, "shift_min" | "breaks_min" | "maintenance_min" | "working_days_per_week">,
): { finishDate: string; workingDays: number; minutesOnLastDay: number } {
  const start = parseIsoDate(startDate);
  if (!start) throw new Error("Start date must be a valid date (YYYY-MM-DD).");
  const perDay = availableMinutesPerDay(station);
  if (perDay <= 0) throw new Error("The work station has no available time per day.");
  const isWorkingDay = (d: Date) => {
    const iso = d.getUTCDay() === 0 ? 7 : d.getUTCDay(); // Monday = 1 … Sunday = 7
    return iso <= station.working_days_per_week;
  };
  let day = start;
  let remaining = totalMinutes;
  let workingDays = 0;
  // Zero minutes: finishes on the start day (or the next working day).
  for (let guard = 0; guard < 20000; guard++) {
    if (isWorkingDay(day)) {
      workingDays++;
      if (remaining <= perDay) {
        return { finishDate: toIsoDate(day), workingDays, minutesOnLastDay: Math.max(0, remaining) };
      }
      remaining -= perDay;
    }
    day = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1));
  }
  throw new Error("The order is too long to schedule (more than 50 years).");
}

// ---------------------------------------------------------------------------
// 4.6 Quality and 4.5 order tracking

export type BatchCounts = {
  units_started: number;
  units_produced: number;
  defective: number;
  second_pass: number;
  scrapped: number;
};

export type QualitySummary = {
  produced: number;
  defective: number;
  secondPass: number;
  scrapped: number;
  /** produced − defective + second pass */
  conforming: number;
  /** (produced − defective) ÷ produced */
  firstPassYield: number | null;
  /** scrapped ÷ produced */
  scrapRate: number | null;
  /** second pass ÷ produced */
  reworkRate: number | null;
  /** defective units neither reworked nor scrapped yet */
  pendingRework: number;
};

export function qualitySummary(batches: BatchCounts[]): QualitySummary {
  const sum = (k: keyof BatchCounts) => batches.reduce((s, b) => s + b[k], 0);
  const produced = sum("units_produced");
  const defective = sum("defective");
  const secondPass = sum("second_pass");
  const scrapped = sum("scrapped");
  const ratio = (x: number) => (produced > 0 ? x / produced : null);
  return {
    produced,
    defective,
    secondPass,
    scrapped,
    conforming: produced - defective + secondPass,
    firstPassYield: ratio(produced - defective),
    scrapRate: ratio(scrapped),
    reworkRate: ratio(secondPass),
    pendingRework: defective - secondPass - scrapped,
  };
}

export type OrderProgress = {
  unitsRequired: number;
  unitsToStart: number;
  started: number;
  /** good units finished (conforming) */
  finished: number;
  scrapped: number;
  /** started − (finished + scrapped): in process, or defective awaiting rework */
  inProduction: number;
  /** to start − started (never below 0) */
  inQueue: number;
  /** finished ÷ required */
  progress: number;
};

export function orderProgress(unitsRequired: number, expectedScrapRate: number, batches: BatchCounts[]): OrderProgress {
  const toStart = unitsToStart(unitsRequired, expectedScrapRate);
  const q = qualitySummary(batches);
  const started = batches.reduce((s, b) => s + b.units_started, 0);
  return {
    unitsRequired,
    unitsToStart: toStart,
    started,
    finished: q.conforming,
    scrapped: q.scrapped,
    inProduction: started - (q.conforming + q.scrapped),
    inQueue: Math.max(0, toStart - started),
    progress: unitsRequired > 0 ? q.conforming / unitsRequired : 0,
  };
}

/**
 * Measured cycle time = Σ (finish − start − setup) ÷ Σ units produced, over finished batches.
 * Returns null when no finished batch has produced units.
 */
export function measuredCycleTime(
  batches: { started_at: string; finished_at: string | null; setup_time_min: number; units_produced: number }[],
): number | null {
  let minutes = 0;
  let units = 0;
  for (const b of batches) {
    if (!b.finished_at || b.units_produced <= 0) continue;
    const elapsed = (Date.parse(b.finished_at) - Date.parse(b.started_at)) / 60000;
    minutes += Math.max(0, elapsed - b.setup_time_min);
    units += b.units_produced;
  }
  return units > 0 ? minutes / units : null;
}

// ---------------------------------------------------------------------------
// 4.4 Inventory

export type InventoryTransaction = { occurred_on: string; type: "receipt" | "issue" | "adjustment"; quantity: number };

export function signedQuantity(t: InventoryTransaction): number {
  return t.type === "issue" ? -t.quantity : t.quantity;
}

/** On hand = opening stock + receipts − issues ± adjustments; available = on hand − reserved. */
export function stockPosition(openingStock: number, transactions: InventoryTransaction[], reserved: number) {
  const received = transactions.filter((t) => t.type === "receipt").reduce((s, t) => s + t.quantity, 0);
  const issued = transactions.filter((t) => t.type === "issue").reduce((s, t) => s + t.quantity, 0);
  const adjusted = transactions.filter((t) => t.type === "adjustment").reduce((s, t) => s + t.quantity, 0);
  const onHand = openingStock + received - issued + adjusted;
  return { received, issued, adjusted, onHand, reserved, available: onHand - reserved };
}

/** Weekly ledger: closing = opening + received − issued (± adjustments); next opening = this closing. */
export function weeklyLedger(openingStock: number, transactions: InventoryTransaction[], firstWeek: string, weeks: number) {
  const start = parseIsoDate(firstWeek);
  if (!start) throw new Error("First week must be a valid date.");
  let opening = openingStock;
  // Transactions before the first week roll into the opening balance.
  for (const t of transactions) if (t.occurred_on < firstWeek) opening += signedQuantity(t);
  return Array.from({ length: weeks }, (_, i) => {
    const from = toIsoDate(addWeeks(start, i));
    const to = toIsoDate(addWeeks(start, i + 1));
    const inWeek = transactions.filter((t) => t.occurred_on >= from && t.occurred_on < to);
    const received = inWeek.filter((t) => t.type === "receipt").reduce((s, t) => s + t.quantity, 0);
    const issued = inWeek.filter((t) => t.type === "issue").reduce((s, t) => s + t.quantity, 0);
    const adjusted = inWeek.filter((t) => t.type === "adjustment").reduce((s, t) => s + t.quantity, 0);
    const row = { week: from, opening, received, issued, adjusted, closing: opening + received - issued + adjusted };
    opening = row.closing;
    return row;
  });
}
