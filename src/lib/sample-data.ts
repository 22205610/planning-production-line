import { addWeeks, mondayOf, toIsoDate } from "@/lib/dates";

/*
 * A small office-furniture factory used as sample data. Values are chosen to be
 * realistic: holding cost is 30% of unit cost per year, components have their own
 * lead times, and demand has a trend, a 13-week season and noise.
 *
 * The demand series is deterministic (seeded), so everyone who loads the sample
 * gets the same numbers and results can be checked by hand.
 * It contains one deliberate data-entry error (a value ten times too large)
 * that the anomaly check in AI Insights should find.
 */

export const SAMPLE_PRODUCTS = [
  { code: "OC-200", name: "Office Chair", type: "finished", unit: "pcs", unit_cost: 260, setup_cost: 180, holding_cost_year: 78, lead_time_weeks: 1, safety_stock: 20, opening_stock: 300, weekly_capacity: 400, expected_scrap_rate: 0.02 },
  { code: "EC-100", name: "Executive Chair", type: "finished", unit: "pcs", unit_cost: 410, setup_cost: 220, holding_cost_year: 123, lead_time_weeks: 2, safety_stock: 10, opening_stock: 160, weekly_capacity: 150, expected_scrap_rate: 0.03 },
  { code: "SA-10", name: "Seat Assembly", type: "component", unit: "pcs", unit_cost: 70, setup_cost: 90, holding_cost_year: 21, lead_time_weeks: 1, safety_stock: 30, opening_stock: 400, weekly_capacity: 600, expected_scrap_rate: 0.01 },
  { code: "BR-10", name: "Backrest", type: "component", unit: "pcs", unit_cost: 55, setup_cost: 80, holding_cost_year: 16.5, lead_time_weeks: 1, safety_stock: 30, opening_stock: 400, weekly_capacity: 600, expected_scrap_rate: 0.01 },
  { code: "BS-5", name: "Five-star Base", type: "component", unit: "pcs", unit_cost: 38, setup_cost: 60, holding_cost_year: 11.4, lead_time_weeks: 2, safety_stock: 40, opening_stock: 600, weekly_capacity: null, expected_scrap_rate: 0 },
  { code: "GC-1", name: "Gas Cylinder", type: "raw", unit: "pcs", unit_cost: 12, setup_cost: 40, holding_cost_year: 3.6, lead_time_weeks: 3, safety_stock: 60, opening_stock: 800, weekly_capacity: null, expected_scrap_rate: 0 },
  { code: "CS-1", name: "Castor Wheel", type: "raw", unit: "pcs", unit_cost: 1.8, setup_cost: 30, holding_cost_year: 0.54, lead_time_weeks: 2, safety_stock: 200, opening_stock: 3000, weekly_capacity: null, expected_scrap_rate: 0 },
  { code: "FB-1", name: "Foam Block", type: "raw", unit: "pcs", unit_cost: 6.5, setup_cost: 35, holding_cost_year: 1.95, lead_time_weeks: 2, safety_stock: 80, opening_stock: 900, weekly_capacity: null, expected_scrap_rate: 0 },
  { code: "FA-1", name: "Upholstery Fabric", type: "raw", unit: "m", unit_cost: 9, setup_cost: 45, holding_cost_year: 2.7, lead_time_weeks: 3, safety_stock: 100, opening_stock: 1700, weekly_capacity: null, expected_scrap_rate: 0 },
] as const;

export const SAMPLE_BOM = [
  { parent: "OC-200", component: "SA-10", qty: 1 },
  { parent: "OC-200", component: "BR-10", qty: 1 },
  { parent: "OC-200", component: "BS-5", qty: 1 },
  { parent: "OC-200", component: "GC-1", qty: 1 },
  { parent: "OC-200", component: "CS-1", qty: 5 },
  { parent: "EC-100", component: "SA-10", qty: 1 },
  { parent: "EC-100", component: "BR-10", qty: 1 },
  { parent: "EC-100", component: "BS-5", qty: 1 },
  { parent: "EC-100", component: "GC-1", qty: 1 },
  { parent: "EC-100", component: "CS-1", qty: 5 },
  { parent: "EC-100", component: "FA-1", qty: 0.8 },
  { parent: "SA-10", component: "FB-1", qty: 1 },
  { parent: "SA-10", component: "FA-1", qty: 1.2 },
  { parent: "BR-10", component: "FB-1", qty: 0.5 },
  { parent: "BR-10", component: "FA-1", qty: 0.9 },
] as const;

export const SAMPLE_WORK_STATIONS = [
  { name: "Cutting & Sewing", stations_available: 2, shift_min: 480, breaks_min: 45, maintenance_min: 15, working_days_per_week: 5 },
  { name: "Upholstery", stations_available: 2, shift_min: 480, breaks_min: 45, maintenance_min: 15, working_days_per_week: 5 },
  { name: "Assembly", stations_available: 3, shift_min: 480, breaks_min: 45, maintenance_min: 20, working_days_per_week: 5 },
] as const;

export const SAMPLE_ROUTINGS = [
  { product: "OC-200", station: "Assembly", sequence: 10, setup: 45, cycle: 6.5 },
  { product: "EC-100", station: "Assembly", sequence: 10, setup: 60, cycle: 9 },
  { product: "SA-10", station: "Cutting & Sewing", sequence: 10, setup: 30, cycle: 4 },
  { product: "SA-10", station: "Upholstery", sequence: 20, setup: 20, cycle: 5 },
  { product: "BR-10", station: "Cutting & Sewing", sequence: 10, setup: 30, cycle: 3.5 },
  { product: "BR-10", station: "Upholstery", sequence: 20, setup: 20, cycle: 4.5 },
] as const;

/** Mulberry32: a tiny seeded pseudo-random generator (deterministic). */
function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SAMPLE_WEEKS = 52;
/** Index (0-based) of the week with the deliberate data-entry error. */
export const SAMPLE_ANOMALY_WEEK = 33;

/** Weekly demand for the two finished products: trend + 13-week season + noise. */
export function sampleDemand(lastCompleteMonday: Date) {
  const first = addWeeks(lastCompleteMonday, -(SAMPLE_WEEKS - 1));
  const rand = seededRandom(20261126);
  const rows: { product: string; week: string; quantity: number }[] = [];

  for (let t = 0; t < SAMPLE_WEEKS; t++) {
    const week = toIsoDate(addWeeks(first, t));
    const season = Math.sin((2 * Math.PI * t) / 13);
    const noiseA = (rand() - 0.5) * 16;
    const noiseB = (rand() - 0.5) * 8;

    let chairs = Math.round(118 + 0.6 * t + 12 * season + noiseA);
    if (t === SAMPLE_ANOMALY_WEEK) chairs *= 10; // deliberate typo: an extra zero
    const executive = Math.round(42 + 0.25 * t + 5 * season + noiseB);

    rows.push({ product: "OC-200", week, quantity: Math.max(0, chairs) });
    rows.push({ product: "EC-100", week, quantity: Math.max(0, executive) });
  }
  return rows;
}

export function buildSampleWorkspace(today: Date) {
  // The last complete week is the one before the current week.
  const lastCompleteMonday = addWeeks(mondayOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))), -1);
  return {
    products: SAMPLE_PRODUCTS.map((p) => ({
      ...p,
      notes:
        p.code === "OC-200"
          ? "Sample data. The demand history contains one deliberate data-entry error for the anomaly check."
          : "Sample data.",
    })),
    workStations: SAMPLE_WORK_STATIONS.map((s) => ({ ...s })),
    bom: SAMPLE_BOM,
    routings: SAMPLE_ROUTINGS,
    demand: sampleDemand(lastCompleteMonday),
  };
}
