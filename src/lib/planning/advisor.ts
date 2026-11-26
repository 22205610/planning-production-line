import { weekLabel } from "@/lib/dates";
import type { Product } from "@/lib/types";
import { FORECAST_METHOD_NAMES } from "./forecasting";
import { detectAnomalies, levelToCapacity, recommendedSafetyStock, simulateStockoutRisk, type LevellingResult, type RiskResult } from "./insights";
import { METHOD_NAMES } from "./lot-sizing";
import type { PlanSet, PlanningData } from "./model";

/*
 * Smart Insights: a rule-based expert system over the plan (PLAN.md 4.10.6).
 * Every insight is built from numbers the engine calculated, so it can be checked on the
 * page it links to. Ranking: critical problems, then warnings, then savings (largest
 * first), then information.
 */

export type Severity = "critical" | "warning" | "saving" | "info";

export type Insight = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  href: string;
  /** Money for savings, otherwise a severity score used for ordering within a group */
  value: number;
};

export type SafetyStockRow = {
  product: Product;
  errorStdDev: number;
  z: number;
  leadTimeUsed: number;
  recommended: number;
  current: number;
  /** (recommended − current) × H: positive = costs more per year, negative = saves */
  annualHoldingChange: number;
};

export type RiskRow = { product: Product; risk: RiskResult; method: string };
export type AnomalyRow = { product: Product; week: string; value: number; median: number; score: number };
export type LevellingRow = { product: Product; capacity: number; levelling: LevellingResult; original: number[] };

export type Advice = {
  insights: Insight[];
  safetyStock: SafetyStockRow[];
  risks: RiskRow[];
  anomalies: AnomalyRow[];
  levelling: LevellingRow[];
};

const ORDER: Record<Severity, number> = { critical: 0, warning: 1, saving: 2, info: 3 };

function money(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function buildAdvice(data: PlanningData, plan: PlanSet, serviceLevel = data.settings.default_service_level): Advice {
  const currency = data.settings.currency;
  const insights: Insight[] = [];
  const safetyStock: SafetyStockRow[] = [];
  const risks: RiskRow[] = [];
  const anomalies: AnomalyRow[] = [];
  const levelling: LevellingRow[] = [];
  const byId = new Map(data.products.map((p) => [p.id, p]));
  const mrpById = new Map(plan.mrp.map((r) => [r.item.id, r]));

  for (const [productId, f] of plan.forecasts) {
    const product = byId.get(productId);
    if (!product) continue;

    // Anomalies in the demand history
    const found = detectAnomalies(f.history.map((h) => h.quantity));
    for (const a of found) {
      anomalies.push({ product, week: f.history[a.index].period_start, value: a.value, median: a.median, score: a.score });
    }
    if (found.length > 0) {
      const first = found[0];
      insights.push({
        id: `anomaly-${productId}`,
        severity: "warning",
        title: `${found.length === 1 ? "1 demand value looks" : `${found.length} demand values look`} wrong for ${product.code}`,
        detail: `${weekLabel(f.history[first.index].period_start)} has ${first.value} against a typical ${first.median}. A data-entry error like this distorts forecasts and plans.`,
        href: "/app/demand",
        value: Math.abs(first.score),
      });
    }

    if (!f.result) continue;
    const accuracy = f.result.backtest.accuracy;

    // Forecast bias
    if (accuracy.mad > 0 && Math.abs(accuracy.bias) > accuracy.mad / 2) {
      insights.push({
        id: `bias-${productId}`,
        severity: "info",
        title: `Forecasts for ${product.code} are consistently ${accuracy.bias > 0 ? "too low" : "too high"}`,
        detail: `On the test weeks the average error was ${accuracy.bias > 0 ? "+" : ""}${Math.round(accuracy.bias * 10) / 10} ${product.unit} per week with ${FORECAST_METHOD_NAMES[f.result.method]}. Check for a recent change in demand.`,
        href: "/app/forecasting",
        value: Math.abs(accuracy.bias),
      });
    }

    // Safety stock for the target service level
    const sd = accuracy.errorStdDev;
    if (sd !== null) {
      const ss = recommendedSafetyStock(serviceLevel, sd, product.lead_time_weeks);
      const change = (ss.units - product.safety_stock) * product.holding_cost_year;
      safetyStock.push({
        product,
        errorStdDev: sd,
        z: ss.z,
        leadTimeUsed: ss.leadTimeUsed,
        recommended: ss.units,
        current: product.safety_stock,
        annualHoldingChange: change,
      });
      if (product.safety_stock < ss.units) {
        insights.push({
          id: `ss-low-${productId}`,
          severity: "warning",
          title: `Raise safety stock for ${product.code} from ${product.safety_stock} to ${ss.units}`,
          detail: `Forecast errors vary by ±${Math.round(sd * 10) / 10} ${product.unit} a week. For a ${pct(serviceLevel)} service level, z = ${ss.z.toFixed(3)} and SS = z × σ × √${ss.leadTimeUsed}. Extra holding: ${money(change, currency)} per year.`,
          href: "/app/insights",
          value: ss.units - product.safety_stock,
        });
      } else if (product.safety_stock - ss.units >= Math.max(5, ss.units * 0.2)) {
        insights.push({
          id: `ss-high-${productId}`,
          severity: "saving",
          title: `Safety stock for ${product.code} could drop from ${product.safety_stock} to ${ss.units}`,
          detail: `That still gives a ${pct(serviceLevel)} service level and saves ${money(-change, currency)} of holding cost per year.`,
          href: "/app/insights",
          value: -change,
        });
      }
    }

    // Stockout risk of the chosen plan
    const record = mrpById.get(productId);
    if (record && sd !== null) {
      const forecastValues = f.result.values.slice(f.offset - 1, f.offset - 1 + plan.weeks.length);
      const risk = simulateStockoutRisk({
        openingStock: product.opening_stock,
        receipts: record.result.periods.map((p) => p.plannedReceipt),
        forecast: forecastValues,
        errorStdDev: sd,
      });
      risks.push({ product, risk, method: record.result.method });
      const worst = risk.worstWeek ? risk.stockoutProbability[risk.worstWeek - 1] : 0;
      if (worst >= 0.1) {
        insights.push({
          id: `risk-${productId}`,
          severity: worst >= 0.25 ? "critical" : "warning",
          title: `${pct(worst)} chance of running out of ${product.code} in ${weekLabel(plan.weeks[risk.worstWeek! - 1])}`,
          detail: `1,000 simulated demand scenarios against the ${METHOD_NAMES[record.result.method]} plan give a ${pct(risk.fillRate)} fill rate. Raising safety stock lowers the risk.`,
          href: "/app/insights",
          value: worst,
        });
      }
    }

    // Cheapest lot-sizing method
    const comparison = plan.comparisons.get(productId);
    const best = comparison?.results.find((r) => r.method === comparison.cheapest);
    const l4l = comparison?.results.find((r) => r.method === "L4L");
    if (best && l4l && best.method !== "L4L") {
      const saving = l4l.totals.relevantCost - best.totals.relevantCost;
      if (saving > 0.005) {
        insights.push({
          id: `method-${productId}`,
          severity: "saving",
          title: `Use ${METHOD_NAMES[best.method]} for ${product.code}: save ${money(saving, currency)}`,
          detail: `Over ${plan.weeks.length} weeks, setup + holding falls from ${money(l4l.totals.relevantCost, currency)} (Lot-for-Lot) to ${money(best.totals.relevantCost, currency)}, ${pct(saving / l4l.totals.relevantCost)} less, with ${best.orders} instead of ${l4l.orders} orders.`,
          href: "/app/cost-analysis",
          value: saving,
        });
      }
    }
  }

  // Product capacity and past-due orders (every planned item)
  for (const record of plan.mrp) {
    const product = byId.get(record.item.id);
    if (!product) continue;
    const releases = record.result.periods.map((p) => p.plannedRelease);
    if (product.weekly_capacity && record.result.periods.some((p) => p.overCapacity)) {
      const lev = levelToCapacity(releases, product.weekly_capacity, record.result.holdingCostPerWeek);
      levelling.push({ product, capacity: product.weekly_capacity, levelling: lev, original: releases });
      const moved = lev.moves.reduce((s, m) => s + m.units, 0);
      insights.push({
        id: `capacity-${product.id}`,
        severity: lev.unresolved.length ? "critical" : "warning",
        title: `${product.code} needs more than ${product.weekly_capacity} units in ${record.result.periods.filter((p) => p.overCapacity).length} week(s)`,
        detail: lev.unresolved.length
          ? `Moving work earlier cannot fix it: ${lev.unresolved.map((u) => `${u.units} units in ${weekLabel(plan.weeks[u.week - 1])}`).join(", ")} still exceed capacity. Plan overtime or an extra shift.`
          : `Moving ${moved} units to earlier weeks fixes it for ${money(lev.extraHoldingCost, currency)} of extra holding cost.`,
        href: "/app/insights",
        value: moved,
      });
    }
    if (record.result.pastDue.length > 0) {
      const units = record.result.pastDue.reduce((s, x) => s + x.quantity, 0);
      insights.push({
        id: `pastdue-${product.id}`,
        severity: "critical",
        title: `${units} ${product.unit} of ${product.code} should already have been ordered`,
        detail: `The ${product.lead_time_weeks}-week lead time means these orders were due before this week. Expedite them or shorten the lead time.`,
        href: "/app/mrp",
        value: units,
      });
    }
  }

  // Work-station overloads
  for (const row of plan.capacity) {
    const over = row.weeks.filter((w) => w.status === "over");
    if (over.length === 0) continue;
    const peak = over.reduce((a, b) => (b.utilisation > a.utilisation ? b : a));
    insights.push({
      id: `station-${row.station.id}`,
      severity: "critical",
      title: `${row.station.name} is overloaded in ${over.length} week${over.length > 1 ? "s" : ""}`,
      detail: `Peak load is ${pct(peak.utilisation)} of capacity in ${weekLabel(plan.weeks[peak.week - 1])} (${Math.round(peak.loadMinutes)} of ${peak.capacityMinutes} minutes).`,
      href: "/app/capacity",
      value: peak.utilisation,
    });
  }

  insights.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.value - a.value);
  return { insights, safetyStock, risks, anomalies, levelling };
}
