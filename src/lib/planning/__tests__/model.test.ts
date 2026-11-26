import { describe, expect, it } from "vitest";
import { buildSampleWorkspace } from "@/lib/sample-data";
import type { PlanningData } from "@/lib/planning/model";
import { buildPlan } from "../model";
import { DEFAULT_SETTINGS as SETTINGS } from "@/lib/types";

function sampleData(): PlanningData {
  const s = buildSampleWorkspace(new Date(Date.UTC(2026, 10, 26))); // Thu 26 Nov 2026
  const products = s.products.map((p) => ({
    ...p,
    id: p.code,
    notes: null,
    created_at: "",
    updated_at: "",
  }));
  const workStations = s.workStations.map((w) => ({ ...w, id: w.name }));
  return {
    products: products as PlanningData["products"],
    bom: s.bom.map((b, i) => ({ id: String(i), parent_id: b.parent, component_id: b.component, qty_per_unit: b.qty })),
    demand: s.demand.map((d, i) => ({ id: String(i), product_id: d.product, period_start: d.week, quantity: d.quantity })),
    workStations,
    routings: s.routings.map((r, i) => ({
      id: String(i),
      product_id: r.product,
      work_station_id: r.station,
      sequence: r.sequence,
      setup_time_min: r.setup,
      standard_cycle_time_min: r.cycle,
    })),
    settings: SETTINGS,
    firstWeek: "2026-11-23",
  };
}

describe("planning model on the sample factory", () => {
  const data = sampleData();
  const plan = buildPlan(data, { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 });

  it("forecasts both finished products and plans all 9 items", () => {
    expect(plan.mrpError).toBeNull();
    expect([...plan.forecasts.values()].every((f) => f.error === null)).toBe(true);
    expect(plan.mrp.map((r) => r.item.code).sort()).toEqual(["BR-10", "BS-5", "CS-1", "EC-100", "FA-1", "FB-1", "GC-1", "OC-200", "SA-10"]);
    expect(plan.weeks[0]).toBe("2026-11-23");
  });

  it("every component's gross requirement equals the parents' releases × quantity, rounded up", () => {
    const byId = new Map(plan.mrp.map((r) => [r.item.id, r]));
    for (const r of plan.mrp) {
      const parents = data.bom.filter((b) => b.component_id === r.item.id);
      if (parents.length === 0) continue;
      r.result.periods.forEach((p, t) => {
        const exact = parents.reduce((s, b) => s + (byId.get(b.parent_id)?.result.periods[t].plannedRelease ?? 0) * b.qty_per_unit, 0);
        const pastDue = t === 0 ? r.pastDueRequirement : 0;
        expect(p.grossRequirement).toBe(Math.ceil(Math.round(exact * 1e6) / 1e6) + pastDue);
      });
    }
  });

  it("loads only routed products and uses the corrected capacity formula", () => {
    const assembly = plan.capacity.find((c) => c.station.name === "Assembly")!;
    expect(assembly.weeks[0].capacityMinutes).toBe(3 * (480 - 45 - 20) * 5);
    const loaded = new Set(plan.capacity.flatMap((c) => c.weeks.flatMap((w) => w.orders.map((o) => o.productId))));
    expect([...loaded].every((id) => ["OC-200", "EC-100", "SA-10", "BR-10"].includes(id))).toBe(true);
  });

  it("uses the cheapest method for each finished product", () => {
    for (const [id, method] of plan.topMethods) expect(method).toBe(plan.comparisons.get(id)!.cheapest);
  });

});

import { buildAdvice } from "../advisor";

describe("smart insights on the sample factory", () => {
  const data = sampleData();
  const plan = buildPlan(data, { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 });
  const advice = buildAdvice(data, plan, 0.95);

  it("finds the deliberate data-entry error", () => {
    expect(advice.anomalies.map((a) => a.product.code)).toEqual(["OC-200"]);
    expect(advice.insights.some((i) => i.id === "anomaly-OC-200")).toBe(true);
  });

  it("ranks critical problems first and savings by size", () => {
    const order = { critical: 0, warning: 1, saving: 2, info: 3 } as const;
    for (let i = 1; i < advice.insights.length; i++) {
      const a = advice.insights[i - 1];
      const b = advice.insights[i];
      expect(order[a.severity]).toBeLessThanOrEqual(order[b.severity]);
      if (a.severity === b.severity) expect(a.value).toBeGreaterThanOrEqual(b.value);
    }
  });

  it("recommends safety stock with SS = z × σ × √L", () => {
    for (const row of advice.safetyStock) {
      expect(row.recommended).toBe(Math.ceil(row.z * row.errorStdDev * Math.sqrt(row.leadTimeUsed) - 1e-9));
    }
  });
});
