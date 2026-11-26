import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SAMPLE_ANOMALY_WEEK, sampleDemand } from "@/lib/sample-data";
import { detectAnomalies, inverseNormal, levelToCapacity, recommendedSafetyStock, simulateStockoutRisk } from "../insights";

describe("inverse normal", () => {
  it("matches standard z-table values", () => {
    expect(inverseNormal(0.5)).toBeCloseTo(0, 9);
    expect(inverseNormal(0.9)).toBeCloseTo(1.2815516, 6);
    expect(inverseNormal(0.95)).toBeCloseTo(1.6448536, 6);
    expect(inverseNormal(0.975)).toBeCloseTo(1.959964, 6);
    expect(inverseNormal(0.99)).toBeCloseTo(2.3263479, 6);
    expect(inverseNormal(0.01)).toBeCloseTo(-2.3263479, 6);
  });
});

describe("safety stock", () => {
  it("SS = z × σ × √L, rounded up", () => {
    // 95%: 1.6449 × 10 × √4 = 32.90 → 33
    const r = recommendedSafetyStock(0.95, 10, 4);
    expect(r.exact).toBeCloseTo(32.897, 3);
    expect(r.units).toBe(33);
    // Lead time 0 still covers one week
    expect(recommendedSafetyStock(0.95, 10, 0).leadTimeUsed).toBe(1);
  });
});

describe("anomaly detection", () => {
  it("finds the extra-zero typo in the sample data and nothing else", () => {
    const chairs = sampleDemand(new Date(Date.UTC(2026, 10, 16)))
      .filter((r) => r.product === "OC-200")
      .map((r) => r.quantity);
    const found = detectAnomalies(chairs);
    expect(found.map((a) => a.index)).toEqual([SAMPLE_ANOMALY_WEEK]);
  });

  it("handles flat series without dividing by zero", () => {
    expect(detectAnomalies([100, 100, 100, 100, 100, 100])).toEqual([]);
    expect(detectAnomalies([100, 100, 100, 100, 100, 900]).map((a) => a.index)).toEqual([5]);
  });
});

describe("stockout simulation", () => {
  it("is deterministic and shows no risk when demand is certain and covered", () => {
    const params = { openingStock: 0, receipts: [100, 100, 100], forecast: [100, 100, 100], errorStdDev: 0 };
    const r = simulateStockoutRisk(params);
    expect(r.stockoutProbability).toEqual([0, 0, 0]);
    expect(r.fillRate).toBe(1);
    expect(simulateStockoutRisk({ ...params, errorStdDev: 20 })).toEqual(simulateStockoutRisk({ ...params, errorStdDev: 20 }));
  });

  it("gives about 50% risk with no safety stock and symmetric demand", () => {
    const r = simulateStockoutRisk({ openingStock: 0, receipts: [100], forecast: [100], errorStdDev: 20, runs: 20000 });
    // P(demand > 100) ≈ P(Z > 0.025) ≈ 0.49 (rounding to whole units)
    expect(r.stockoutProbability[0]).toBeGreaterThan(0.45);
    expect(r.stockoutProbability[0]).toBeLessThan(0.52);
  });

  it("matches the normal distribution for a 1.645σ buffer (about 5% risk)", () => {
    const r = simulateStockoutRisk({ openingStock: 33, receipts: [100], forecast: [100], errorStdDev: 20, runs: 20000 });
    expect(r.stockoutProbability[0]).toBeGreaterThan(0.03);
    expect(r.stockoutProbability[0]).toBeLessThan(0.07);
  });
});

describe("capacity levelling", () => {
  it("moves the excess to the nearest earlier week (landing-page example)", () => {
    // FPR releases 345, 0, 0, 450 with capacity 400: move 50 from week 4 to week 3
    const r = levelToCapacity([345, 0, 0, 450, 0, 0, 275, 0], 400, 1.5);
    expect(r.releases).toEqual([345, 0, 50, 400, 0, 0, 275, 0]);
    expect(r.moves).toEqual([{ fromWeek: 4, toWeek: 3, units: 50 }]);
    expect(r.extraHoldingCost).toBe(75); // 50 units × 1 week × 1.50
    expect(r.unresolved).toEqual([]);
  });

  it("reports what cannot be moved", () => {
    const r = levelToCapacity([500, 300], 400, 1);
    expect(r.unresolved).toEqual([{ week: 1, units: 100 }]);
  });

  it("never moves work later and never loses units", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 900 }), { minLength: 1, maxLength: 12 }), fc.integer({ min: 1, max: 600 }), (rel, cap) => {
        const r = levelToCapacity(rel, cap, 1);
        expect(r.releases.reduce((s, x) => s + x, 0)).toBe(rel.reduce((s, x) => s + x, 0));
        r.moves.forEach((m) => expect(m.toWeek).toBeLessThan(m.fromWeek));
        // Cumulative production by any week is never less than before (nothing is late)
        let a = 0;
        let b = 0;
        rel.forEach((x, i) => {
          a += x;
          b += r.releases[i];
          expect(b).toBeGreaterThanOrEqual(a);
        });
        // Every week is within capacity unless reported as unresolved
        r.releases.forEach((x, i) => {
          if (x > cap) expect(r.unresolved.some((u) => u.week === i + 1)).toBe(true);
        });
      }),
      { numRuns: 400 },
    );
  });
});
