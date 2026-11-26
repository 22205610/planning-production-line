import { describe, expect, it } from "vitest";
import { runMrp, type MrpItem } from "../mrp";
import {
  capacityRequirements,
  finishDate,
  measuredCycleTime,
  orderProgress,
  processingMinutes,
  qualitySummary,
  stockPosition,
  unitsToStart,
  weeklyLedger,
} from "../shop-floor";

const item = (id: string, extra: Partial<MrpItem> = {}): MrpItem => ({
  id,
  code: id,
  leadTimeWeeks: 0,
  safetyStock: 0,
  openingStock: 0,
  setupCost: 0,
  holdingCostPerYear: 1,
  unitCost: 1,
  weeklyCapacity: null,
  ...extra,
});

describe("MRP explosion", () => {
  // Chair = 1 Seat + 5 Castors; Seat = 1.2 m Fabric
  const bom = [
    { id: "1", parent_id: "CHAIR", component_id: "SEAT", qty_per_unit: 1 },
    { id: "2", parent_id: "CHAIR", component_id: "CASTOR", qty_per_unit: 5 },
    { id: "3", parent_id: "SEAT", component_id: "FABRIC", qty_per_unit: 1.2 },
  ];

  it("explodes releases level by level with lead-time offsets", () => {
    const { records, order } = runMrp({
      items: [
        item("CHAIR", { leadTimeWeeks: 1 }),
        item("SEAT", { leadTimeWeeks: 1, openingStock: 30 }),
        item("CASTOR"),
        item("FABRIC", { leadTimeWeeks: 1 }),
      ],
      bom,
      independentDemand: { CHAIR: [0, 0, 100, 50] },
      horizon: 4,
      weeksPerYear: 52,
      holdingBasis: "ending",
    });
    expect(order).toEqual(["CHAIR", "CASTOR", "SEAT", "FABRIC"]);
    const get = (id: string) => records.find((r) => r.item.id === id)!.result.periods;
    // Chair receipts weeks 3–4, released one week earlier
    expect(get("CHAIR").map((p) => p.plannedRelease)).toEqual([0, 100, 50, 0]);
    // Castors: 5 per chair in the release weeks, no lead time
    expect(get("CASTOR").map((p) => p.grossRequirement)).toEqual([0, 500, 250, 0]);
    // Seats: GR 100 and 50, opening stock 30 → net 70 in week 2, 50 in week 3, released a week earlier
    expect(get("SEAT").map((p) => p.netRequirement)).toEqual([0, 70, 50, 0]);
    expect(get("SEAT").map((p) => p.plannedRelease)).toEqual([70, 50, 0, 0]);
    // Fabric: 1.2 m per seat → 84 m and 60 m (exact decimals, rounded up)
    expect(get("FABRIC").map((p) => p.grossRequirement)).toEqual([84, 60, 0, 0]);
  });

  it("rounds fractional component requirements up, never down", () => {
    const { records } = runMrp({
      items: [item("CHAIR"), item("SEAT"), item("CASTOR"), item("FABRIC")],
      bom,
      independentDemand: { CHAIR: [3] },
      horizon: 1,
      weeksPerYear: 52,
      holdingBasis: "ending",
    });
    // 3 seats × 1.2 = 3.6 m → 4 m
    expect(records.find((r) => r.item.id === "FABRIC")!.result.periods[0].grossRequirement).toBe(4);
  });

  it("moves past-due component requirements into week 1", () => {
    const { records } = runMrp({
      items: [item("CHAIR", { leadTimeWeeks: 2 }), item("SEAT"), item("CASTOR"), item("FABRIC")],
      bom,
      independentDemand: { CHAIR: [10, 0, 0] },
      horizon: 3,
      weeksPerYear: 52,
      holdingBasis: "ending",
    });
    const chair = records.find((r) => r.item.id === "CHAIR")!;
    expect(chair.result.pastDue).toEqual([{ receiptPeriod: 1, quantity: 10 }]);
    const castor = records.find((r) => r.item.id === "CASTOR")!;
    expect(castor.pastDueRequirement).toBe(50);
    expect(castor.result.periods[0].grossRequirement).toBe(50);
  });
});

describe("capacity requirements planning", () => {
  const station = { id: "A", name: "Assembly", stations_available: 3, shift_min: 480, breaks_min: 45, maintenance_min: 20, working_days_per_week: 5 };
  it("adds setup plus units-to-start × cycle time per order", () => {
    const [row] = capacityRequirements(
      [station],
      [{ product_id: "CHAIR", work_station_id: "A", setup_time_min: 45, standard_cycle_time_min: 6.5 }],
      [{ productId: "CHAIR", week: 1, quantity: 98 }, { productId: "CHAIR", week: 2, quantity: 1000 }],
      { CHAIR: 0.02 },
      2,
    );
    // Week 1: ⌈98 / 0.98⌉ = 100 units → 45 + 100 × 6.5 = 695 min of 3 × 415 × 5 = 6,225
    expect(row.weeks[0].loadMinutes).toBe(695);
    expect(row.weeks[0].capacityMinutes).toBe(6225);
    expect(row.weeks[0].status).toBe("ok");
    // Week 2: ⌈1000 / 0.98⌉ = 1,021 → 45 + 6,636.5 = 6,681.5 → 107% → over
    expect(row.weeks[1].loadMinutes).toBe(6681.5);
    expect(row.weeks[1].status).toBe("over");
  });
});

describe("time analysis", () => {
  it("splits units over parallel stations", () => {
    // 100 units on 3 stations: ⌈100/3⌉ = 34 per station → 30 + 34 × 4 = 166 min
    expect(processingMinutes(100, 3, 30, 4)).toBe(166);
  });

  it("counts only available minutes on working days", () => {
    const ws = { shift_min: 480, breaks_min: 60, maintenance_min: 0, working_days_per_week: 5 }; // 420 min/day, Mon–Fri
    // Friday 2026-11-27, 900 min: Fri 420, (weekend skipped), Mon 420, Tue 60 → Tue 2026-12-01
    expect(finishDate("2026-11-27", 900, ws)).toEqual({ finishDate: "2026-12-01", workingDays: 3, minutesOnLastDay: 60 });
    // Starting on a Saturday begins on Monday
    expect(finishDate("2026-11-28", 100, ws).finishDate).toBe("2026-11-30");
  });
});

describe("quality, order tracking and inventory", () => {
  const batches = [
    { units_started: 112, units_produced: 110, defective: 10, second_pass: 6, scrapped: 4 },
    { units_started: 50, units_produced: 0, defective: 0, second_pass: 0, scrapped: 0 },
  ];

  it("computes conforming units and rates with the corrected formulas", () => {
    const q = qualitySummary(batches);
    expect(q.conforming).toBe(106); // 110 − 10 + 6
    expect(q.firstPassYield).toBeCloseTo(100 / 110, 12);
    expect(q.scrapRate).toBeCloseTo(4 / 110, 12);
    expect(q.reworkRate).toBeCloseTo(6 / 110, 12);
    expect(q.pendingRework).toBe(0);
  });

  it("tracks an order so every unit is accounted for", () => {
    expect(unitsToStart(100, 0.1)).toBe(112);
    expect(unitsToStart(90, 0.1)).toBe(100);
    const p = orderProgress(150, 0.1, batches); // to start ⌈150 / 0.9⌉ = 167
    expect(p).toMatchObject({ unitsToStart: 167, started: 162, finished: 106, scrapped: 4, inProduction: 52, inQueue: 5 });
    // to start = queue + in production + finished + scrapped
    expect(p.inQueue + p.inProduction + p.finished + p.scrapped).toBe(p.unitsToStart);
  });

  it("measures cycle time without setup", () => {
    // 2 h batch with 20 min setup and 50 units → (120 − 20) / 50 = 2 min/unit
    expect(
      measuredCycleTime([{ started_at: "2026-11-23T08:00:00Z", finished_at: "2026-11-23T10:00:00Z", setup_time_min: 20, units_produced: 50 }]),
    ).toBe(2);
  });

  it("keeps the inventory balance", () => {
    const tx = [
      { occurred_on: "2026-11-20", type: "receipt" as const, quantity: 10 },
      { occurred_on: "2026-11-23", type: "receipt" as const, quantity: 100 },
      { occurred_on: "2026-11-25", type: "issue" as const, quantity: 70 },
      { occurred_on: "2026-12-01", type: "adjustment" as const, quantity: -5 },
    ];
    expect(stockPosition(40, tx, 30)).toMatchObject({ onHand: 75, available: 45 });
    const ledger = weeklyLedger(40, tx, "2026-11-23", 2);
    expect(ledger[0]).toMatchObject({ opening: 50, received: 100, issued: 70, closing: 80 });
    expect(ledger[1]).toMatchObject({ opening: 80, adjusted: -5, closing: 75 });
  });
});
