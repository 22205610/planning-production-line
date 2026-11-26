import { addWeeks, parseIsoDate, toIsoDate } from "@/lib/dates";
import type { BomItem, DemandPoint, Product, Routing, Settings, WorkStation } from "@/lib/types";
import { autoForecast, forecast, ForecastInputError, type ForecastMethod, type ForecastParams, type ForecastResult } from "./forecasting";
import { compareMethods, LotSizingInputError, planLotSizing, type LotSizingInput, type LotSizingMethod, type LotSizingResult } from "./lot-sizing";
import { runMrp, type MrpRecord } from "./mrp";
import { capacityRequirements } from "./shop-floor";

/*
 * The planning model ties the engine together so every page shows the same numbers:
 *   demand history → forecast → gross requirements → lot sizing → MRP → capacity.
 *
 * Planning weeks start at `firstWeek` (the Monday of the current week). A forecast made
 * from history that ends earlier is stepped forward to the first planning week.
 * Forecasts are rounded to whole units to become gross requirements.
 */

export type PlanningData = {
  products: Product[];
  bom: BomItem[];
  demand: DemandPoint[];
  workStations: WorkStation[];
  routings: Routing[];
  settings: Settings;
  /** Monday of the first planning week, YYYY-MM-DD */
  firstWeek: string;
};

export type ForecastChoice = { method: ForecastMethod | "AUTO"; params?: ForecastParams };

export type ProductForecast = {
  productId: string;
  history: DemandPoint[];
  /** Weeks between the last history week and the first planning week (1 = no gap) */
  offset: number;
  result: ForecastResult | null;
  /** Candidate accuracies when the method is chosen automatically */
  candidates?: ReturnType<typeof autoForecast>["candidates"];
  /** Forecast for the planning horizon, rounded to whole units */
  grossRequirements: number[];
  error: string | null;
};

export function planningWeeks(firstWeek: string, horizon: number): string[] {
  const start = parseIsoDate(firstWeek)!;
  return Array.from({ length: horizon }, (_, i) => toIsoDate(addWeeks(start, i)));
}

function weeksBetween(a: string, b: string): number {
  return Math.round((parseIsoDate(b)!.getTime() - parseIsoDate(a)!.getTime()) / (7 * 86400000));
}

export function productForecast(
  data: PlanningData,
  productId: string,
  horizon: number,
  choice: ForecastChoice = { method: "AUTO" },
  seasonLength = 13,
): ProductForecast {
  const history = data.demand
    .filter((d) => d.product_id === productId)
    .sort((a, b) => a.period_start.localeCompare(b.period_start));
  const empty = (error: string): ProductForecast => ({
    productId,
    history,
    offset: 1,
    result: null,
    grossRequirements: Array(horizon).fill(0),
    error,
  });
  if (history.length === 0) return empty("No demand history.");
  const lastWeek = history[history.length - 1].period_start;
  const offset = Math.max(1, weeksBetween(lastWeek, data.firstWeek));
  if (offset > 104) return empty("The demand history ends more than two years before today.");
  const series = history.map((h) => h.quantity);
  const total = offset - 1 + horizon;
  try {
    let result: ForecastResult;
    let candidates: ProductForecast["candidates"];
    if (choice.method === "AUTO") {
      const auto = autoForecast(series, total, data.settings.forecast_holdout_share, {
        seasonLength,
        weights: choice.params?.weights,
      });
      result = auto.best;
      candidates = auto.candidates;
    } else {
      result = forecast(choice.method, series, total, data.settings.forecast_holdout_share, { seasonLength, ...choice.params });
    }
    const grossRequirements = result.values.slice(offset - 1).map((v) => Math.round(v));
    return { productId, history, offset, result, candidates, grossRequirements, error: null };
  } catch (error) {
    if (error instanceof ForecastInputError) return empty(error.message);
    throw error;
  }
}

export function lotSizingInputFor(
  product: Product,
  settings: Settings,
  grossRequirements: number[],
  method: LotSizingMethod,
  fprPeriods = 3,
): LotSizingInput {
  return {
    grossRequirements,
    openingStock: product.opening_stock,
    safetyStock: product.safety_stock,
    leadTimeWeeks: product.lead_time_weeks,
    setupCost: product.setup_cost,
    holdingCostPerYear: product.holding_cost_year,
    unitCost: product.unit_cost,
    weeklyCapacity: product.weekly_capacity,
    weeksPerYear: settings.weeks_per_year,
    holdingBasis: settings.holding_cost_basis,
    method,
    fprPeriods,
    eoq: { rounding: settings.eoq_rounding, useMultiples: settings.eoq_use_multiples, capAtCapacity: settings.eoq_cap_at_capacity },
  };
}

/** Products that have demand history (they get forecasts and independent demand). */
export function plannedProducts(data: PlanningData): Product[] {
  const withDemand = new Set(data.demand.map((d) => d.product_id));
  return data.products.filter((p) => withDemand.has(p.id));
}

export type TopLevelChoice = LotSizingMethod | "CHEAPEST";

export type PlanSet = {
  weeks: string[];
  forecasts: Map<string, ProductForecast>;
  /** Lot-sizing method used for each planned (independent-demand) product */
  topMethods: Map<string, LotSizingMethod>;
  comparisons: Map<string, ReturnType<typeof compareMethods>>;
  mrp: MrpRecord[];
  mrpError: string | null;
  capacity: ReturnType<typeof capacityRequirements>;
};

/** Full plan: forecasts → lot sizing for products with demand → MRP for every level → capacity. */
export function buildPlan(
  data: PlanningData,
  options: { horizon: number; topMethod: TopLevelChoice; componentMethod: LotSizingMethod; fprPeriods: number; seasonLength?: number },
): PlanSet {
  const weeks = planningWeeks(data.firstWeek, options.horizon);
  const forecasts = new Map<string, ProductForecast>();
  const comparisons = new Map<string, ReturnType<typeof compareMethods>>();
  const topMethods = new Map<string, LotSizingMethod>();
  const independentDemand: Record<string, number[]> = {};

  for (const product of plannedProducts(data)) {
    const f = productForecast(data, product.id, options.horizon, { method: "AUTO" }, options.seasonLength);
    forecasts.set(product.id, f);
    if (f.error) continue;
    independentDemand[product.id] = f.grossRequirements;
    const comparison = compareMethods(lotSizingInputFor(product, data.settings, f.grossRequirements, "L4L", options.fprPeriods));
    comparisons.set(product.id, comparison);
    topMethods.set(product.id, options.topMethod === "CHEAPEST" ? comparison.cheapest ?? "L4L" : options.topMethod);
  }

  let mrp: MrpRecord[] = [];
  let mrpError: string | null = null;
  try {
    mrp = runMrp({
      items: data.products.map((p) => ({
        id: p.id,
        code: p.code,
        leadTimeWeeks: p.lead_time_weeks,
        safetyStock: p.safety_stock,
        openingStock: p.opening_stock,
        setupCost: p.setup_cost,
        holdingCostPerYear: p.holding_cost_year,
        unitCost: p.unit_cost,
        weeklyCapacity: p.weekly_capacity,
        method: topMethods.get(p.id) ?? options.componentMethod,
        fprPeriods: options.fprPeriods,
      })),
      bom: data.bom,
      independentDemand,
      horizon: options.horizon,
      weeksPerYear: data.settings.weeks_per_year,
      holdingBasis: data.settings.holding_cost_basis,
      eoq: { rounding: data.settings.eoq_rounding, useMultiples: data.settings.eoq_use_multiples, capAtCapacity: data.settings.eoq_cap_at_capacity },
    }).records;
  } catch (error) {
    if (error instanceof LotSizingInputError) mrpError = error.message;
    else throw error;
  }

  const scrap = Object.fromEntries(data.products.map((p) => [p.id, p.expected_scrap_rate]));
  const orders = mrp.flatMap((r) =>
    r.result.periods.filter((p) => p.plannedRelease > 0).map((p) => ({ productId: r.item.id, week: p.period, quantity: p.plannedRelease })),
  );
  const capacity = capacityRequirements(data.workStations, data.routings, orders, scrap, options.horizon);

  return { weeks, forecasts, topMethods, comparisons, mrp, mrpError, capacity };
}

/** Plans one product with one method (Production Schedule page). */
export function planProduct(
  data: PlanningData,
  product: Product,
  grossRequirements: number[],
  method: LotSizingMethod,
  fprPeriods: number,
): { result: LotSizingResult | null; error: string | null } {
  try {
    return { result: planLotSizing(lotSizingInputFor(product, data.settings, grossRequirements, method, fprPeriods)), error: null };
  } catch (error) {
    if (error instanceof LotSizingInputError) return { result: null, error: error.message };
    throw error;
  }
}
