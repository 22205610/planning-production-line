import { describe, expect, it } from "vitest";
import { productSchema, settingsSchema, workStationSchema } from "@/lib/validation/master-data";
import { availableMinutesPerDay, weeklyCapacityMinutes } from "@/lib/planning/capacity";

const product = {
  code: "OC-200",
  name: "Office Chair",
  type: "finished",
  unit: "pcs",
  unit_cost: "260",
  setup_cost: "180",
  holding_cost_year: "78",
  lead_time_weeks: "1",
  safety_stock: "20",
  opening_stock: "40",
  weekly_capacity: "",
  expected_scrap_rate: "2.5",
  notes: "",
};

describe("validation", () => {
  it("converts form text to typed values", () => {
    const r = productSchema.parse(product);
    expect(r.unit_cost).toBe(260);
    expect(r.weekly_capacity).toBeNull();
    expect(r.expected_scrap_rate).toBe(0.025); // percent → fraction
    expect(r.notes).toBeNull();
  });

  it("rejects empty numbers instead of treating them as zero", () => {
    expect(productSchema.safeParse({ ...product, setup_cost: "" }).success).toBe(false);
  });

  it("rejects values outside the allowed range", () => {
    expect(productSchema.safeParse({ ...product, unit_cost: "-1" }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, lead_time_weeks: "1.5" }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, expected_scrap_rate: "50" }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, weekly_capacity: "0" }).success).toBe(false);
  });

  it("requires breaks plus maintenance to be shorter than the shift", () => {
    const ws = { name: "Assembly", stations_available: "3", shift_min: "480", breaks_min: "45", maintenance_min: "20", working_days_per_week: "5" };
    expect(workStationSchema.safeParse(ws).success).toBe(true);
    expect(workStationSchema.safeParse({ ...ws, breaks_min: "460" }).success).toBe(false);
  });

  it("calculates available time and weekly capacity", () => {
    const ws = { stations_available: 3, shift_min: 480, breaks_min: 45, maintenance_min: 20, working_days_per_week: 5 };
    expect(availableMinutesPerDay(ws)).toBe(415);
    expect(weeklyCapacityMinutes(ws)).toBe(6225); // 3 × 415 × 5
  });

  it("stores service level and test share as fractions", () => {
    const r = settingsSchema.parse({
      currency: "eur",
      weeks_per_year: "52",
      working_days_per_week: "5",
      holding_cost_basis: "ending",
      eoq_rounding: "up",
      eoq_use_multiples: true,
      eoq_cap_at_capacity: false,
      default_service_level: "95",
      forecast_holdout_share: "25",
    });
    expect(r.currency).toBe("EUR");
    expect(r.default_service_level).toBe(0.95);
    expect(r.forecast_holdout_share).toBe(0.25);
  });
});
