/*
 * AI Insights algorithms (PLAN.md 4.10). Deterministic: the simulation uses a seeded
 * random generator, so the same inputs always give the same answer.
 */

// ---------------------------------------------------------------------------
// Inverse standard normal (Acklam's algorithm, relative error < 1.2e-9)

const A = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
const B = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
const C = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
const Dd = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];

/** z such that P(Z ≤ z) = p for a standard normal Z. Example: 0.95 → 1.6449. */
export function inverseNormal(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error("Probability must be between 0 and 1.");
  const low = 0.02425;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((Dd[0] * q + Dd[1]) * q + Dd[2]) * q + Dd[3]) * q + 1);
  }
  if (p > 1 - low) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((Dd[0] * q + Dd[1]) * q + Dd[2]) * q + Dd[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) * q) / (((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1);
}

// ---------------------------------------------------------------------------
// 4.10.3 Safety stock

/**
 * SS = z × σₑ × √L, rounded up to whole units.
 * σₑ = standard deviation of weekly forecast errors; L = lead time in weeks (at least 1,
 * because stock must also cover the week of the review itself).
 */
export function recommendedSafetyStock(serviceLevel: number, errorStdDev: number, leadTimeWeeks: number) {
  const z = inverseNormal(serviceLevel);
  const L = Math.max(1, leadTimeWeeks);
  const exact = z * Math.max(0, errorStdDev) * Math.sqrt(L);
  return { z, leadTimeUsed: L, exact, units: Math.max(0, Math.ceil(exact - 1e-9)) };
}

// ---------------------------------------------------------------------------
// 4.10.2 Anomaly detection (modified z-score, Iglewicz & Hoaglin)

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const ANOMALY_THRESHOLD = 3.5;

/**
 * Mᵢ = 0.6745 × (xᵢ − median) ÷ MAD, with MAD = median |xᵢ − median|.
 * |Mᵢ| > 3.5 marks a likely data error. When MAD is 0 (more than half the values are
 * identical), the mean absolute deviation is used instead: Mᵢ = (xᵢ − median) ÷ (1.253314 × MeanAD).
 */
export function detectAnomalies(values: number[]): { index: number; value: number; score: number; median: number }[] {
  if (values.length < 5) return [];
  const med = median(values);
  const deviations = values.map((v) => Math.abs(v - med));
  const mad = median(deviations);
  let score: (v: number) => number;
  if (mad > 0) {
    score = (v) => (0.6745 * (v - med)) / mad;
  } else {
    const meanAd = deviations.reduce((s, d) => s + d, 0) / values.length;
    if (meanAd === 0) return [];
    score = (v) => (v - med) / (1.253314 * meanAd);
  }
  return values
    .map((value, index) => ({ index, value, score: score(value), median: med }))
    .filter((a) => Math.abs(a.score) > ANOMALY_THRESHOLD);
}

// ---------------------------------------------------------------------------
// 4.10.4 Stockout risk (Monte Carlo)

/** Mulberry32 seeded generator → uniform (0, 1). */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
}

/** Standard normal sample (Box–Muller). */
function normal(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
}

export type RiskResult = {
  runs: number;
  /** Share of runs with a shortage in each week */
  stockoutProbability: number[];
  /** Served demand ÷ total demand, averaged over runs */
  fillRate: number;
  worstWeek: number | null;
};

/**
 * Replays a production plan against random demand: weekly demand ~ Normal(forecast, σₑ),
 * floored at 0 and rounded to whole units. Unmet demand is lost (not back-ordered).
 */
export function simulateStockoutRisk(params: {
  openingStock: number;
  receipts: number[];
  scheduledReceipts?: number[];
  forecast: number[];
  errorStdDev: number;
  runs?: number;
  seed?: number;
}): RiskResult {
  const runs = params.runs ?? 1000;
  const n = params.forecast.length;
  const rand = seededRandom(params.seed ?? 20261126);
  const shortWeeks = Array<number>(n).fill(0);
  let served = 0;
  let demanded = 0;
  for (let r = 0; r < runs; r++) {
    let onHand = params.openingStock;
    for (let t = 0; t < n; t++) {
      const demand = Math.max(0, Math.round(params.forecast[t] + params.errorStdDev * normal(rand)));
      const available = onHand + (params.receipts[t] ?? 0) + (params.scheduledReceipts?.[t] ?? 0);
      const sold = Math.min(available, demand);
      if (sold < demand) shortWeeks[t]++;
      served += sold;
      demanded += demand;
      onHand = available - sold;
    }
  }
  const stockoutProbability = shortWeeks.map((s) => s / runs);
  const max = Math.max(0, ...stockoutProbability);
  return {
    runs,
    stockoutProbability,
    fillRate: demanded > 0 ? served / demanded : 1,
    worstWeek: max > 0 ? stockoutProbability.indexOf(max) + 1 : null,
  };
}

// ---------------------------------------------------------------------------
// 4.10.5 Capacity levelling

export type LevellingResult = {
  releases: number[];
  moves: { fromWeek: number; toWeek: number; units: number }[];
  /** Units that could not be moved earlier (week 1 or every earlier week is full) */
  unresolved: { week: number; units: number }[];
  /** Extra holding cost: Σ units moved × weeks earlier × h */
  extraHoldingCost: number;
};

/**
 * Moves the part of each week's planned release above capacity to the nearest earlier weeks
 * that have spare capacity. Work is only ever moved earlier, so no order becomes late.
 */
export function levelToCapacity(releases: number[], capacity: number, holdingCostPerWeek: number): LevellingResult {
  if (!(capacity > 0)) throw new Error("Capacity must be greater than 0.");
  const levelled = [...releases];
  const moves: LevellingResult["moves"] = [];
  const unresolved: LevellingResult["unresolved"] = [];
  let extra = 0;
  for (let t = levelled.length - 1; t >= 0; t--) {
    let excess = levelled[t] - capacity;
    for (let s = t - 1; s >= 0 && excess > 0; s--) {
      const spare = capacity - levelled[s];
      if (spare <= 0) continue;
      const units = Math.min(spare, excess);
      levelled[s] += units;
      levelled[t] -= units;
      excess -= units;
      moves.push({ fromWeek: t + 1, toWeek: s + 1, units });
      extra += units * (t - s) * holdingCostPerWeek;
    }
    if (excess > 0) unresolved.push({ week: t + 1, units: excess });
  }
  return { releases: levelled, moves, unresolved: unresolved.reverse(), extraHoldingCost: Math.round(extra * 10000) / 10000 };
}
