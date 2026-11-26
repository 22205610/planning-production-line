import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dec } from "../decimal";
import {
  compareMethods,
  economicOrderQuantity,
  netRequirementSeries,
  planLotSizing,
  wagnerWhitinReceipts,
  type LotSizingInput,
  type LotSizingMethod,
} from "../lot-sizing";

/*
 * Reference case (worked by hand, see comments): Office Chair, 8 weeks.
 * GR = 120 135 110 150 140 160 130 145 (Σ 1,090), opening stock 40, safety stock 20,
 * S = 180, H = 78 per year, 52 weeks → h = 1.50 per unit-week, lead time 0.
 */
const base: LotSizingInput = {
  grossRequirements: [120, 135, 110, 150, 140, 160, 130, 145],
  openingStock: 40,
  safetyStock: 20,
  leadTimeWeeks: 0,
  setupCost: 180,
  holdingCostPerYear: 78,
  unitCost: 260,
  weeklyCapacity: 400,
  weeksPerYear: 52,
  holdingBasis: "ending",
  method: "L4L",
  fprPeriods: 3,
  eoq: { rounding: "up", useMultiples: true },
};

const receiptsOf = (method: LotSizingMethod, extra: Partial<LotSizingInput> = {}) =>
  planLotSizing({ ...base, ...extra, method }).periods.map((p) => p.plannedReceipt);
const onHandOf = (method: LotSizingMethod) => planLotSizing({ ...base, method }).periods.map((p) => p.projectedOnHand);

describe("netting", () => {
  it("nets opening stock and safety stock: NR1 = 120 + 20 − 40 = 100", () => {
    expect(netRequirementSeries(base)).toEqual([100, 135, 110, 150, 140, 160, 130, 145]);
  });

  it("uses scheduled receipts before planning new orders", () => {
    // Week 2 already has 100 arriving: NR2 = 135 + 20 − (20 + 100) = 35
    const d = netRequirementSeries({ ...base, scheduledReceipts: [0, 100, 0, 0, 0, 0, 0, 0] });
    expect(d.slice(0, 2)).toEqual([100, 35]);
  });
});

describe("Lot-for-Lot", () => {
  it("orders exactly the net requirement every week", () => {
    const r = planLotSizing(base);
    expect(r.periods.map((p) => p.plannedReceipt)).toEqual([100, 135, 110, 150, 140, 160, 130, 145]);
    expect(r.periods.every((p) => p.projectedOnHand === 20)).toBe(true);
    // 8 orders × 180 = 1,440; holding 8 weeks × 20 units × 1.50 = 240
    expect(r.totals).toMatchObject({ setupCost: 1440, holdingCost: 240, relevantCost: 1680, units: 1070 }); // 1,090 − (40 − 20) opening surplus
    expect(r.totals.productionCost).toBe(1070 * 260);
  });
});

describe("Fixed Period Requirements (P = 3)", () => {
  it("covers three weeks per order (landing-page example)", () => {
    expect(receiptsOf("FPR")).toEqual([345, 0, 0, 450, 0, 0, 275, 0]);
    expect(onHandOf("FPR")).toEqual([265, 130, 20, 320, 180, 20, 165, 20]);
    const r = planLotSizing({ ...base, method: "FPR" });
    // 3 orders × 180 = 540; Σ on hand 1,120 × 1.50 = 1,680
    expect(r.totals).toMatchObject({ setupCost: 540, holdingCost: 1680, relevantCost: 2220 });
  });

  it("flags the week whose release exceeds capacity (450 > 400)", () => {
    const r = planLotSizing({ ...base, method: "FPR" });
    expect(r.periods.filter((p) => p.overCapacity).map((p) => p.period)).toEqual([4]);
  });
});

describe("EOQ", () => {
  it("computes Q* = √(2DS/H) exactly", () => {
    // D = 1,090 / 8 × 52 = 7,085 → 2 × 7,085 × 180 / 78 = 32,700 → Q* = 180.83
    const r = planLotSizing({ ...base, method: "EOQ" });
    expect(r.eoq).toEqual({ annualDemand: 7085, qStar: 180.8314, orderQuantity: 181, cappedOrders: 0 });
    expect(economicOrderQuantity(1000, 50, 10).toNumber()).toBe(100); // √(2·1000·50/10) = √10,000
  });

  it("orders multiples of Q when a week needs it", () => {
    // Worked by hand: receipts 181 in weeks 1, 2, 4, 5, 6, 7
    expect(receiptsOf("EOQ")).toEqual([181, 181, 0, 181, 181, 181, 181, 0]);
    expect(onHandOf("EOQ")).toEqual([101, 147, 37, 68, 109, 130, 181, 36]);
    const r = planLotSizing({ ...base, method: "EOQ" });
    // 6 × 180 = 1,080; Σ on hand 809 × 1.50 = 1,213.50
    expect(r.totals).toMatchObject({ setupCost: 1080, holdingCost: 1213.5, relevantCost: 2293.5, units: 1086 });
  });

  it("orders several lots when the requirement is larger than Q", () => {
    const r = planLotSizing({ ...base, method: "EOQ", grossRequirements: [500], eoq: { rounding: "up", useMultiples: true, annualDemand: 7085 } });
    expect(r.periods[0].plannedReceipt).toBe(543); // NR = 480 → ⌈480/181⌉ = 3 lots
    const single = planLotSizing({ ...base, method: "EOQ", grossRequirements: [500], eoq: { rounding: "up", useMultiples: false, annualDemand: 7085 } });
    expect(single.periods[0].plannedReceipt).toBe(480); // max(181, 480)
  });

  it("rounds to the nearest unit when chosen", () => {
    const r = planLotSizing({ ...base, method: "EOQ", eoq: { rounding: "nearest", useMultiples: true } });
    expect(r.eoq?.orderQuantity).toBe(181);
    const low = planLotSizing({ ...base, method: "EOQ", eoq: { rounding: "nearest", useMultiples: true, annualDemand: 7059 } });
    expect(low.eoq?.qStar).toBe(180.4993); // √32,580
    expect(low.eoq?.orderQuantity).toBe(180);
  });

  it("refuses a zero holding cost instead of dividing by zero", () => {
    expect(() => planLotSizing({ ...base, method: "EOQ", holdingCostPerYear: 0 })).toThrow(/holding cost greater than 0/);
  });
});

describe("Silver-Meal and Wagner-Whitin", () => {
  it("Silver-Meal groups weeks 2 and 3 only (1.5 × 110 = 165 < 180)", () => {
    expect(receiptsOf("SM")).toEqual([100, 245, 0, 150, 140, 160, 130, 145]);
    const r = planLotSizing({ ...base, method: "SM" });
    // 7 orders = 1,260; Σ on hand = 8 × 20 + 110 = 270 → 405
    expect(r.totals).toMatchObject({ setupCost: 1260, holdingCost: 405, relevantCost: 1665 });
  });

  it("Wagner-Whitin finds the same optimum here", () => {
    expect(receiptsOf("WW")).toEqual([100, 245, 0, 150, 140, 160, 130, 145]);
  });

  it("Wagner-Whitin beats Silver-Meal when the heuristic stops too early", () => {
    // d = 90 30 30 80 30 10, S = 70, h = 1 (worked by hand)
    // Silver-Meal: weeks 1–2 (avg 100/2 = 50, adding week 3 gives 160/3 = 53.3 → stop),
    //   week 3 alone (adding week 4 gives 150/2 = 75 > 70), weeks 4–6 (avg 120/3 = 40).
    //   Cost = 3 × 70 + holding (30 + 40 + 10) = 290.
    // Wagner-Whitin: weeks 1–3 and 4–6. Cost = 2 × 70 + holding (60 + 30 + 40 + 10) = 280.
    const input = {
      ...base,
      grossRequirements: [90, 30, 30, 80, 30, 10],
      openingStock: 0,
      safetyStock: 0,
      setupCost: 70,
      holdingCostPerYear: 52, // h = 1 per unit-week
    };
    const sm = planLotSizing({ ...input, method: "SM" });
    const ww = planLotSizing({ ...input, method: "WW" });
    expect(sm.periods.map((p) => p.plannedReceipt)).toEqual([120, 0, 30, 120, 0, 0]);
    expect(ww.periods.map((p) => p.plannedReceipt)).toEqual([150, 0, 0, 120, 0, 0]);
    expect(sm.totals.relevantCost).toBe(290);
    expect(ww.totals.relevantCost).toBe(280);
  });

  it("chooses the cheapest method on setup + holding cost", () => {
    const { cheapest, results } = compareMethods(base);
    expect(cheapest).toBe("SM"); // SM and WW tie at 1,665; the first one found is kept
    const ww = results.find((r) => r.method === "WW")!;
    expect(ww.totals.relevantCost).toBe(1665);
  });
});

describe("lead time, holding basis and validation", () => {
  it("offsets releases by the lead time and reports past-due orders", () => {
    const r = planLotSizing({ ...base, method: "L4L", leadTimeWeeks: 1 });
    expect(r.pastDue).toEqual([{ receiptPeriod: 1, quantity: 100 }]);
    expect(r.periods.map((p) => p.plannedRelease)).toEqual([135, 110, 150, 140, 160, 130, 145, 0]);
  });

  it("average-inventory basis adds exactly Σ GR × h ÷ 2 to every plan", () => {
    for (const method of ["L4L", "FPR", "SM", "WW", "EOQ"] as LotSizingMethod[]) {
      const ending = planLotSizing({ ...base, method }).totals.holdingCost;
      const average = planLotSizing({ ...base, method, holdingBasis: "average" }).totals.holdingCost;
      expect(average - ending).toBeCloseTo((1090 * 1.5) / 2, 6);
    }
  });

  it("rejects fractional or negative requirements with a clear message", () => {
    expect(() => planLotSizing({ ...base, grossRequirements: [10, -1] })).toThrow(/week 2/);
    expect(() => planLotSizing({ ...base, grossRequirements: [10.5] })).toThrow(/whole number/);
    expect(() => planLotSizing({ ...base, method: "FPR", fprPeriods: 7 })).toThrow(/2 to 6/);
  });
});

// ---------------------------------------------------------------------------
// Property tests: thousands of random cases

/** Cheapest grouping of d by trying every combination of order weeks (exponential; small n only). */
function bruteForceCost(d: number[], S: number, h: number): number {
  const n = d.length;
  const firstNeed = d.findIndex((x) => x > 0);
  if (firstNeed === -1) return 0;
  let best = Infinity;
  for (let mask = 0; mask < 1 << n; mask++) {
    const orderWeeks = [...Array(n).keys()].filter((i) => mask & (1 << i));
    if (orderWeeks.length === 0 || orderWeeks[0] > firstNeed) continue; // first need must be covered
    const covered = new Map<number, number>();
    let cost = 0;
    for (let k = 0; k < n; k++) {
      if (d[k] === 0) continue;
      const o = orderWeeks.filter((w) => w <= k).pop()!;
      covered.set(o, (covered.get(o) ?? 0) + d[k]);
      cost += h * d[k] * (k - o);
    }
    cost += S * covered.size; // an order that covers nothing is not placed
    best = Math.min(best, cost);
  }
  return best;
}

const inputArb = fc.record({
  grossRequirements: fc.array(fc.integer({ min: 0, max: 300 }), { minLength: 1, maxLength: 10 }),
  openingStock: fc.integer({ min: 0, max: 400 }),
  safetyStock: fc.integer({ min: 0, max: 60 }),
  leadTimeWeeks: fc.integer({ min: 0, max: 3 }),
  setupCost: fc.integer({ min: 0, max: 500 }),
  holdingCostPerYear: fc.integer({ min: 1, max: 200 }),
  fprPeriods: fc.integer({ min: 2, max: 6 }),
});

describe("properties (random inputs)", () => {
  it("Wagner-Whitin equals the brute-force optimum", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 200 }), { minLength: 1, maxLength: 8 }),
        fc.integer({ min: 1, max: 400 }),
        fc.integer({ min: 1, max: 10 }),
        (d, S, h) => {
          const ww = wagnerWhitinReceipts(d, S, dec(h)).cost.toNumber();
          expect(ww).toBe(bruteForceCost(d, S, h));
        },
      ),
      { numRuns: 400 },
    );
  });

  it("every plan balances inventory, keeps safety stock and never beats Wagner-Whitin", () => {
    fc.assert(
      fc.property(inputArb, (arb) => {
        const input: LotSizingInput = { ...base, ...arb, weeklyCapacity: null, unitCost: 10 };
        const ww = planLotSizing({ ...input, method: "WW" }).totals.relevantCost;
        for (const method of ["L4L", "EOQ", "FPR", "SM", "WW"] as LotSizingMethod[]) {
          const r = planLotSizing({ ...input, method });
          let prev = input.openingStock;
          for (const p of r.periods) {
            // Inventory balance: OH_t = OH_{t−1} + SR_t + POR_t − GR_t
            expect(p.projectedOnHand).toBe(prev + p.scheduledReceipt + p.plannedReceipt - p.grossRequirement);
            // Safety stock is kept whenever an order was needed or stock allowed it
            expect(p.projectedOnHand).toBeGreaterThanOrEqual(Math.min(input.safetyStock, prev - p.grossRequirement));
            expect(p.plannedReceipt).toBeGreaterThanOrEqual(p.netRequirement);
            prev = p.projectedOnHand;
          }
          // Releases + past due = receipts
          const released = r.periods.reduce((s, p) => s + p.plannedRelease, 0) + r.pastDue.reduce((s, x) => s + x.quantity, 0);
          expect(released).toBe(r.totals.units);
          // Wagner-Whitin is optimal on setup + holding (ending basis)
          expect(ww).toBeLessThanOrEqual(r.totals.relevantCost + 1e-6);
        }
        // Lot-for-lot never holds more than needed after an order
        const l4l = planLotSizing({ ...input, method: "L4L" });
        for (const p of l4l.periods) if (p.plannedReceipt > 0) expect(p.projectedOnHand).toBe(input.safetyStock);
      }),
      { numRuns: 400 },
    );
  });
});

describe("EOQ capped at capacity (report section 2.2.2)", () => {
  it("cuts orders to the weekly capacity but never below the net requirement", () => {
    // Q = 181; capacity 150. Week 1 NR = 100 → 150 (capped); week 2: OH 70 − 135 → NR 85 → 150 …
    const r = planLotSizing({ ...base, method: "EOQ", weeklyCapacity: 150, eoq: { rounding: "up", useMultiples: true, capAtCapacity: true } });
    expect(r.periods.every((p) => p.plannedReceipt <= 150 || p.plannedReceipt === p.netRequirement)).toBe(true);
    expect(r.periods[0].plannedReceipt).toBe(150);
    expect(r.eoq!.cappedOrders).toBeGreaterThan(0);
    expect(r.notes.join(" ")).toMatch(/capped at the weekly capacity of 150/);
    // A week that needs more than capacity still gets its full net requirement
    const big = planLotSizing({ ...base, method: "EOQ", grossRequirements: [300], weeklyCapacity: 150, eoq: { rounding: "up", useMultiples: true, capAtCapacity: true, annualDemand: 7085 } });
    expect(big.periods[0].plannedReceipt).toBe(280); // NR = 300 + 20 − 40
    expect(big.periods[0].overCapacity).toBe(true);
  });

  it("changes nothing when switched off or when there is no capacity", () => {
    const off = planLotSizing({ ...base, method: "EOQ", weeklyCapacity: 150, eoq: { rounding: "up", useMultiples: true, capAtCapacity: false } });
    expect(off.periods[0].plannedReceipt).toBe(181);
    const none = planLotSizing({ ...base, method: "EOQ", weeklyCapacity: null, eoq: { rounding: "up", useMultiples: true, capAtCapacity: true } });
    expect(none.periods.map((p) => p.plannedReceipt)).toEqual([181, 181, 0, 181, 181, 181, 181, 0]);
  });

  it("keeps every plan valid for random inputs", () => {
    fc.assert(
      fc.property(inputArb, fc.integer({ min: 1, max: 400 }), (arb, cap) => {
        const r = planLotSizing({ ...base, ...arb, method: "EOQ", weeklyCapacity: cap, unitCost: 10, eoq: { rounding: "up", useMultiples: true, capAtCapacity: true } });
        let prev = arb.openingStock;
        for (const p of r.periods) {
          expect(p.plannedReceipt).toBeGreaterThanOrEqual(p.netRequirement);
          expect(p.plannedReceipt).toBeLessThanOrEqual(Math.max(p.netRequirement, cap, 0) || 0);
          expect(p.projectedOnHand).toBe(prev + p.scheduledReceipt + p.plannedReceipt - p.grossRequirement);
          prev = p.projectedOnHand;
        }
      }),
      { numRuns: 300 },
    );
  });
});
