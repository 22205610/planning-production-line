import { describe, expect, it } from "vitest";
import { addWeeks, isMonday, isoWeek, missingWeeks, mondayOf, parseIsoDate, toIsoDate, weekLabel } from "@/lib/dates";

describe("dates", () => {
  it("parses only real calendar dates", () => {
    expect(toIsoDate(parseIsoDate("2026-11-23")!)).toBe("2026-11-23");
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("23/11/2026")).toBeNull();
  });

  it("moves any day to the Monday of its ISO week", () => {
    // 2026-11-23 is a Monday; Sunday 2026-11-29 belongs to the same week.
    for (const d of ["2026-11-23", "2026-11-25", "2026-11-29"]) {
      expect(toIsoDate(mondayOf(parseIsoDate(d)!))).toBe("2026-11-23");
    }
    expect(toIsoDate(mondayOf(parseIsoDate("2026-11-30")!))).toBe("2026-11-30");
    expect(isMonday("2026-11-23")).toBe(true);
    expect(isMonday("2026-11-24")).toBe(false);
  });

  it("computes ISO week numbers, including year boundaries", () => {
    expect(isoWeek(parseIsoDate("2026-01-01")!)).toEqual({ year: 2026, week: 1 }); // Thursday
    expect(isoWeek(parseIsoDate("2027-01-01")!)).toEqual({ year: 2026, week: 53 }); // Friday of W53
    expect(isoWeek(parseIsoDate("2024-12-30")!)).toEqual({ year: 2025, week: 1 });
    expect(weekLabel("2026-11-23")).toBe("W48 2026");
  });

  it("adds weeks across month and year ends", () => {
    expect(toIsoDate(addWeeks(parseIsoDate("2026-12-28")!, 1))).toBe("2027-01-04");
    expect(toIsoDate(addWeeks(parseIsoDate("2026-03-02")!, -1))).toBe("2026-02-23");
  });

  it("finds weeks missing between the first and last week", () => {
    expect(missingWeeks(["2026-01-05", "2026-01-26", "2026-01-12"])).toEqual(["2026-01-19"]);
    expect(missingWeeks(["2026-01-05"])).toEqual([]);
  });
});
