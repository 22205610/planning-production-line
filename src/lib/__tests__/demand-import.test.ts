import { describe, expect, it } from "vitest";
import { parseDateCell, parseDemandRows, parseQuantityCell } from "@/lib/import/demand-import";

const products = [
  { id: "p1", code: "OC-200" },
  { id: "p2", code: "EC-100" },
];

describe("demand import", () => {
  it("reads a clean file and moves dates to Monday", () => {
    const result = parseDemandRows(
      [
        ["Product Code", "Week Start", "Quantity"],
        ["OC-200", "2026-01-05", 120],
        ["oc-200", "2026-01-14", "135"], // lower-case code, Wednesday
        ["EC-100", new Date(Date.UTC(2026, 0, 5)), 44],
      ],
      products,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((r) => [r.productId, r.week, r.quantity, r.error])).toEqual([
      ["p1", "2026-01-05", 120, null],
      ["p1", "2026-01-12", 135, null],
      ["p2", "2026-01-05", 44, null],
    ]);
    expect(result.rows[1].movedToMonday).toBe(true);
  });

  it("finds columns in any order and with alternative names", () => {
    const result = parseDemandRows([["qty", "date", "sku"], [10, "2026-01-05", "EC-100"]], products);
    expect(result.ok && result.rows[0].productId).toBe("p2");
  });

  it("reports problems per row instead of guessing", () => {
    const result = parseDemandRows(
      [
        ["code", "week", "quantity"],
        ["XX-1", "2026-01-05", 5],
        ["OC-200", "not a date", 5],
        ["OC-200", "2026-01-05", -3],
        ["OC-200", "2026-01-05", 2.5],
        ["OC-200", "2026-01-05", 7],
        ["OC-200", "2026-01-07", 8],
      ],
      products,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const errors = result.rows.map((r) => r.error);
    expect(errors[0]).toMatch(/No product/);
    expect(errors[1]).toMatch(/not a date/);
    expect(errors[2]).toMatch(/whole number/);
    expect(errors[3]).toMatch(/whole number/);
    expect(errors[4]).toBeNull();
    expect(errors[5]).toMatch(/Same product and week as line 6/);
  });

  it("explains a missing header", () => {
    const result = parseDemandRows([["a", "b", "c"], ["OC-200", "2026-01-05", 1]], products);
    expect(result.ok).toBe(false);
  });

  it("parses date formats used in spreadsheets", () => {
    const iso = (c: Parameters<typeof parseDateCell>[0]) => parseDateCell(c)?.toISOString().slice(0, 10);
    expect(iso("2026-1-5")).toBe("2026-01-05");
    expect(iso("05.01.2026")).toBe("2026-01-05"); // day first
    expect(iso("05/01/2026")).toBe("2026-01-05");
    expect(iso(46027)).toBe("2026-01-05"); // Excel serial number
    expect(iso("31/02/2026")).toBeUndefined();
  });

  it("parses quantities strictly", () => {
    expect(parseQuantityCell("1,200")).toBe(1200);
    expect(parseQuantityCell("1 200")).toBe(1200);
    expect(parseQuantityCell("1.200")).toBeNull(); // ambiguous between countries
    expect(parseQuantityCell("12a")).toBeNull();
    expect(parseQuantityCell(0)).toBe(0);
  });
});
