import { D, dec, toNumber, type Dec } from "./decimal";

/*
 * Lot sizing for one item over a weekly horizon (PLAN.md 4.1).
 *
 * Netting, week by week (t = 1 … n):
 *   available before receipt  A_t  = OH_{t−1} + SR_t − GR_t
 *   net requirement           NR_t = max(0, SS − A_t) = max(0, GR_t + SS − (OH_{t−1} + SR_t))
 *   projected on hand (end)   OH_t = A_t + POR_t
 *   planned order release     released in week t − lead time (earlier than week 1 = past due)
 *
 * Methods decide the planned receipt POR_t whenever NR_t > 0:
 *   L4L  POR_t = NR_t
 *   EOQ  Q* = √(2DS ÷ H); POR_t = smallest multiple of Q that covers NR_t (or max(Q, NR_t));
 *        optionally capped at the weekly capacity, but never below NR_t
 *   FPR  POR_t covers the net requirements of weeks t … t+P−1
 *   SM   Silver-Meal: extend coverage while the average cost per week keeps falling
 *   WW   Wagner-Whitin: dynamic programming, minimum setup + holding cost (optimal)
 *
 * FPR, SM and WW group the lot-for-lot net requirement series d_t (the net requirements
 * when every week is covered exactly), which is the standard textbook treatment.
 *
 * Costs (exact decimals):
 *   setup      = number of orders × S
 *   holding    = Σ OH_t × h, h = H ÷ weeks per year   (basis "ending", textbook default)
 *              = Σ (begin_t + OH_t) ÷ 2 × h            (basis "average", begin_t = OH_{t−1} + SR_t + POR_t)
 *   production = Σ POR_t × unit cost
 */

export type LotSizingMethod = "L4L" | "EOQ" | "FPR" | "SM" | "WW";

export const METHOD_NAMES: Record<LotSizingMethod, string> = {
  L4L: "Lot-for-Lot",
  EOQ: "Economic Order Quantity",
  FPR: "Fixed Period Requirements",
  SM: "Silver-Meal",
  WW: "Wagner-Whitin",
};

export type LotSizingInput = {
  grossRequirements: number[];
  scheduledReceipts?: number[];
  openingStock: number;
  safetyStock: number;
  leadTimeWeeks: number;
  /** S: cost per order / production run */
  setupCost: number;
  /** H: holding cost per unit per year */
  holdingCostPerYear: number;
  unitCost: number;
  /** Units per week; null = no limit */
  weeklyCapacity: number | null;
  weeksPerYear: number;
  holdingBasis: "ending" | "average";
  method: LotSizingMethod;
  /** FPR: number of weeks each order covers (2–6) */
  fprPeriods?: number;
  eoq?: {
    rounding: "up" | "nearest";
    useMultiples: boolean;
    /**
     * Cap each EOQ order at the weekly capacity (project report, section 2.2.2).
     * An order is never cut below the week's net requirement, because that would cause a shortage.
     */
    capAtCapacity?: boolean;
    /** D per year. Default: average weekly gross requirement × weeks per year. */
    annualDemand?: number;
  };
};

export type LotSizingPeriod = {
  period: number;
  grossRequirement: number;
  scheduledReceipt: number;
  netRequirement: number;
  plannedReceipt: number;
  plannedRelease: number;
  projectedOnHand: number;
  /** Planned release in this week exceeds the weekly capacity. */
  overCapacity: boolean;
};

export type LotSizingResult = {
  method: LotSizingMethod;
  periods: LotSizingPeriod[];
  /** Orders whose release week falls before week 1 because of the lead time. */
  pastDue: { receiptPeriod: number; quantity: number }[];
  orders: number;
  totals: {
    units: number;
    setupCost: number;
    holdingCost: number;
    /** Setup + holding: the cost lot-sizing methods compete on (textbook "relevant cost"). */
    relevantCost: number;
    productionCost: number;
    totalCost: number;
  };
  /** Holding cost per unit per week used in the calculation (H ÷ weeks per year). */
  holdingCostPerWeek: number;
  eoq?: { annualDemand: number; qStar: number; orderQuantity: number; cappedOrders: number };
  notes: string[];
};

export class LotSizingInputError extends Error {}

function checkWholeNonNegative(values: number[], label: string) {
  values.forEach((v, i) => {
    if (!Number.isInteger(v) || v < 0) {
      throw new LotSizingInputError(`${label} in week ${i + 1} must be a whole number of 0 or more (got ${v}).`);
    }
  });
}

function validate(input: LotSizingInput) {
  const n = input.grossRequirements.length;
  if (n < 1 || n > 104) throw new LotSizingInputError("The horizon must be between 1 and 104 weeks.");
  checkWholeNonNegative(input.grossRequirements, "Gross requirement");
  if (input.scheduledReceipts) {
    if (input.scheduledReceipts.length !== n) {
      throw new LotSizingInputError("Scheduled receipts must have one value per week.");
    }
    checkWholeNonNegative(input.scheduledReceipts, "Scheduled receipt");
  }
  for (const [label, v] of [
    ["Opening stock", input.openingStock],
    ["Safety stock", input.safetyStock],
    ["Lead time", input.leadTimeWeeks],
  ] as const) {
    if (!Number.isInteger(v) || v < 0) throw new LotSizingInputError(`${label} must be a whole number of 0 or more.`);
  }
  for (const [label, v] of [
    ["Setup cost", input.setupCost],
    ["Holding cost", input.holdingCostPerYear],
    ["Unit cost", input.unitCost],
  ] as const) {
    if (!Number.isFinite(v) || v < 0) throw new LotSizingInputError(`${label} must be 0 or more.`);
  }
  if (!Number.isInteger(input.weeksPerYear) || input.weeksPerYear < 48 || input.weeksPerYear > 53) {
    throw new LotSizingInputError("Weeks per year must be between 48 and 53.");
  }
  if (input.weeklyCapacity !== null && (!Number.isInteger(input.weeklyCapacity) || input.weeklyCapacity <= 0)) {
    throw new LotSizingInputError("Weekly capacity must be a whole number greater than 0, or empty.");
  }
  if (input.method === "FPR") {
    const p = input.fprPeriods ?? 0;
    if (!Number.isInteger(p) || p < 2 || p > 6) throw new LotSizingInputError("FPR needs a period of 2 to 6 weeks.");
  }
}

/** Lot-for-lot net requirement series d_t (what each week needs when every week is covered exactly). */
export function netRequirementSeries(input: Pick<LotSizingInput, "grossRequirements" | "scheduledReceipts" | "openingStock" | "safetyStock">): number[] {
  const sr = input.scheduledReceipts ?? input.grossRequirements.map(() => 0);
  let onHand = input.openingStock;
  return input.grossRequirements.map((gross, t) => {
    const available = onHand + sr[t] - gross;
    const need = Math.max(0, input.safetyStock - available);
    onHand = available + need;
    return need;
  });
}

/** Cost of holding `units` for `weeks` weeks at h per unit-week. */
function holding(h: Dec, units: number, weeks: number): Dec {
  return h.mul(units).mul(weeks);
}

/** Silver-Meal: receipts that group d into orders, extending while the average cost per week falls. */
export function silverMealReceipts(d: number[], setupCost: number, h: Dec): number[] {
  const receipts = d.map(() => 0);
  let t = 0;
  while (t < d.length) {
    if (d[t] === 0) {
      t++;
      continue;
    }
    let cost = dec(setupCost);
    let weeks = 1;
    let quantity = d[t];
    while (t + weeks < d.length) {
      const nextCost = cost.add(holding(h, d[t + weeks], weeks));
      // Stop at the first increase of the average cost per week (ties extend coverage).
      if (nextCost.div(weeks + 1).gt(cost.div(weeks))) break;
      cost = nextCost;
      quantity += d[t + weeks];
      weeks++;
    }
    receipts[t] = quantity;
    t += weeks;
  }
  return receipts;
}

/** Wagner-Whitin: optimal grouping of d by dynamic programming (setup + holding on ending inventory). */
export function wagnerWhitinReceipts(d: number[], setupCost: number, h: Dec): { receipts: number[]; cost: Dec } {
  const n = d.length;
  const best: Dec[] = [dec(0)]; // best[j] = minimum cost to cover weeks 1..j
  const from: number[] = [0]; // order week (1-based) that covers week j in the best plan; 0 = none needed
  for (let j = 1; j <= n; j++) {
    if (d[j - 1] === 0) {
      best[j] = best[j - 1];
      from[j] = 0;
      continue;
    }
    let bestCost: Dec | null = null;
    let bestStart = j;
    for (let i = 1; i <= j; i++) {
      if (d[i - 1] === 0) continue; // an order is only placed in a week that has a requirement
      let cost = best[i - 1].add(setupCost);
      for (let k = i + 1; k <= j; k++) cost = cost.add(holding(h, d[k - 1], k - i));
      if (bestCost === null || cost.lt(bestCost)) {
        bestCost = cost;
        bestStart = i;
      }
    }
    best[j] = bestCost!;
    from[j] = bestStart;
  }

  const receipts = d.map(() => 0);
  let j = n;
  while (j > 0) {
    if (from[j] === 0) {
      j--;
      continue;
    }
    const i = from[j];
    for (let k = i; k <= j; k++) receipts[i - 1] += d[k - 1];
    j = i - 1;
  }
  return { receipts, cost: best[n] };
}

/** FPR: an order in week t covers the requirements of weeks t … t+P−1. */
export function fixedPeriodReceipts(d: number[], periods: number): number[] {
  const receipts = d.map(() => 0);
  let t = 0;
  while (t < d.length) {
    if (d[t] === 0) {
      t++;
      continue;
    }
    let quantity = 0;
    for (let k = t; k < Math.min(d.length, t + periods); k++) quantity += d[k];
    receipts[t] = quantity;
    t += periods;
  }
  return receipts;
}

export function economicOrderQuantity(annualDemand: number, setupCost: number, holdingCostPerYear: number): Dec {
  if (holdingCostPerYear <= 0) throw new LotSizingInputError("EOQ needs a holding cost greater than 0.");
  return dec(2).mul(annualDemand).mul(setupCost).div(holdingCostPerYear).sqrt();
}

export function planLotSizing(input: LotSizingInput): LotSizingResult {
  validate(input);
  const n = input.grossRequirements.length;
  const gross = input.grossRequirements;
  const sr = input.scheduledReceipts ?? gross.map(() => 0);
  const h = dec(input.holdingCostPerYear).div(input.weeksPerYear);
  const notes: string[] = [];

  // Planned receipts decided in advance for the grouping methods.
  let preset: number[] | null = null;
  const d = netRequirementSeries(input);
  if (input.method === "L4L") preset = d;
  if (input.method === "FPR") preset = fixedPeriodReceipts(d, input.fprPeriods!);
  if (input.method === "SM") preset = silverMealReceipts(d, input.setupCost, h);
  if (input.method === "WW") preset = wagnerWhitinReceipts(d, input.setupCost, h).receipts;

  let eoqInfo: LotSizingResult["eoq"];
  let orderQuantity = 0;
  if (input.method === "EOQ") {
    const annualDemand =
      input.eoq?.annualDemand ?? toNumber(dec(gross.reduce((s, g) => s + g, 0)).div(n).mul(input.weeksPerYear), 4);
    const qStar = annualDemand > 0 ? economicOrderQuantity(annualDemand, input.setupCost, input.holdingCostPerYear) : dec(0);
    const rounding = input.eoq?.rounding ?? "up";
    orderQuantity = (rounding === "up" ? qStar.ceil() : qStar.toDecimalPlaces(0, D.ROUND_HALF_UP)).toNumber();
    if (qStar.gt(0) && orderQuantity < 1) orderQuantity = 1;
    if (orderQuantity === 0) notes.push("Q* is 0 (no demand or no setup cost), so orders equal the net requirement.");
    eoqInfo = { annualDemand, qStar: toNumber(qStar, 4), orderQuantity, cappedOrders: 0 };
  }

  const periods: LotSizingPeriod[] = [];
  const receipts = gross.map(() => 0);
  let onHand = input.openingStock;
  let holdingCost = dec(0);

  for (let t = 0; t < n; t++) {
    const available = onHand + sr[t] - gross[t];
    const netRequirement = Math.max(0, input.safetyStock - available);
    let receipt = 0;
    if (preset) {
      receipt = preset[t];
    } else if (netRequirement > 0) {
      // EOQ
      if (orderQuantity <= 0) receipt = netRequirement;
      else if (input.eoq?.useMultiples ?? true) receipt = Math.ceil(netRequirement / orderQuantity) * orderQuantity;
      else receipt = Math.max(orderQuantity, netRequirement);
      if (input.eoq?.capAtCapacity && input.weeklyCapacity !== null && receipt > input.weeklyCapacity) {
        const capped = Math.max(netRequirement, input.weeklyCapacity);
        if (capped < receipt) {
          receipt = capped;
          eoqInfo!.cappedOrders++;
        }
      }
    }
    if (receipt < netRequirement) {
      // Cannot happen with the methods above; guards against future changes.
      throw new Error(`Internal planning error: week ${t + 1} receipt ${receipt} is below the net requirement ${netRequirement}.`);
    }
    receipts[t] = receipt;
    const begin = onHand + sr[t] + receipt;
    onHand = available + receipt;
    holdingCost =
      input.holdingBasis === "ending"
        ? holdingCost.add(h.mul(onHand))
        : holdingCost.add(h.mul(dec(begin).add(onHand).div(2)));
    periods.push({
      period: t + 1,
      grossRequirement: gross[t],
      scheduledReceipt: sr[t],
      netRequirement,
      plannedReceipt: receipt,
      plannedRelease: 0,
      projectedOnHand: onHand,
      overCapacity: false,
    });
  }

  if (eoqInfo && eoqInfo.cappedOrders > 0) {
    notes.push(`${eoqInfo.cappedOrders} EOQ order${eoqInfo.cappedOrders > 1 ? "s were" : " was"} capped at the weekly capacity of ${input.weeklyCapacity}.`);
  }

  // Offset by lead time.
  const pastDue: LotSizingResult["pastDue"] = [];
  receipts.forEach((q, t) => {
    if (q === 0) return;
    const releaseWeek = t - input.leadTimeWeeks;
    if (releaseWeek < 0) pastDue.push({ receiptPeriod: t + 1, quantity: q });
    else periods[releaseWeek].plannedRelease += q;
  });
  if (pastDue.length > 0) {
    notes.push(
      `${pastDue.length} order${pastDue.length > 1 ? "s" : ""} should have been released before week 1 because of the ${input.leadTimeWeeks}-week lead time.`,
    );
  }
  if (input.weeklyCapacity !== null) {
    for (const p of periods) p.overCapacity = p.plannedRelease > input.weeklyCapacity;
  }

  const units = receipts.reduce((s, q) => s + q, 0);
  const orders = receipts.filter((q) => q > 0).length;
  const setupCost = dec(input.setupCost).mul(orders);
  const productionCost = dec(input.unitCost).mul(units);
  return {
    method: input.method,
    periods,
    pastDue,
    orders,
    totals: {
      units,
      setupCost: toNumber(setupCost, 4),
      holdingCost: toNumber(holdingCost, 4),
      relevantCost: toNumber(setupCost.add(holdingCost), 4),
      productionCost: toNumber(productionCost, 4),
      totalCost: toNumber(setupCost.add(holdingCost).add(productionCost), 4),
    },
    holdingCostPerWeek: toNumber(h, 6),
    eoq: eoqInfo,
    notes,
  };
}

/**
 * Runs every method on the same input. The cheapest method is the one with the lowest
 * setup + holding cost: production cost is the same for every method except where a
 * method makes more than is needed (EOQ), and those extra units stay in stock.
 */
export function compareMethods(
  input: Omit<LotSizingInput, "method">,
  methods: LotSizingMethod[] = ["L4L", "EOQ", "FPR", "SM", "WW"],
): { results: LotSizingResult[]; cheapest: LotSizingMethod | null; errors: Partial<Record<LotSizingMethod, string>> } {
  const results: LotSizingResult[] = [];
  const errors: Partial<Record<LotSizingMethod, string>> = {};
  for (const method of methods) {
    try {
      results.push(planLotSizing({ ...input, method, fprPeriods: input.fprPeriods ?? 3 }));
    } catch (error) {
      if (error instanceof LotSizingInputError) errors[method] = error.message;
      else throw error;
    }
  }
  const cheapest = results.reduce<LotSizingResult | null>(
    (best, r) => (!best || r.totals.relevantCost < best.totals.relevantCost ? r : best),
    null,
  );
  return { results, cheapest: cheapest?.method ?? null, errors };
}
