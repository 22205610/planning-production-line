import { describe, expect, it } from "vitest";
import { explodeStructure, lowLevelCodes, lowestLevelRequirements, whereUsed } from "@/lib/planning/bom";

// Chair = 1 Seat + 1 Back + 5 Castor; Seat = 1 Foam + 1.2 Fabric; Back = 0.5 Foam + 0.9 Fabric
const lines = [
  { id: "1", parent_id: "CHAIR", component_id: "SEAT", qty_per_unit: 1 },
  { id: "2", parent_id: "CHAIR", component_id: "BACK", qty_per_unit: 1 },
  { id: "3", parent_id: "CHAIR", component_id: "CASTOR", qty_per_unit: 5 },
  { id: "4", parent_id: "SEAT", component_id: "FOAM", qty_per_unit: 1 },
  { id: "5", parent_id: "SEAT", component_id: "FABRIC", qty_per_unit: 1.2 },
  { id: "6", parent_id: "BACK", component_id: "FOAM", qty_per_unit: 0.5 },
  { id: "7", parent_id: "BACK", component_id: "FABRIC", qty_per_unit: 0.9 },
];

describe("BOM structure", () => {
  it("lists every level with quantity per one top unit", () => {
    const nodes = explodeStructure("CHAIR", lines, (a, b) => a.id.localeCompare(b.id));
    expect(nodes.map((n) => [n.productId, n.level, n.qtyPerTop])).toEqual([
      ["SEAT", 1, 1],
      ["FOAM", 2, 1],
      ["FABRIC", 2, 1.2],
      ["BACK", 1, 1],
      ["FOAM", 2, 0.5],
      ["FABRIC", 2, 0.9],
      ["CASTOR", 1, 5],
    ]);
  });

  it("sums lowest-level items across paths without floating-point noise", () => {
    const totals = lowestLevelRequirements("CHAIR", lines);
    expect(totals.get("FOAM")).toBe(1.5);
    expect(totals.get("FABRIC")).toBe(2.1); // 1.2 + 0.9, not 2.0999999999999996
    expect(totals.get("CASTOR")).toBe(5);
    expect(totals.has("SEAT")).toBe(false);
  });

  it("multiplies quantities through several levels", () => {
    const deep = [
      { id: "a", parent_id: "A", component_id: "B", qty_per_unit: 2 },
      { id: "b", parent_id: "B", component_id: "C", qty_per_unit: 3 },
      { id: "c", parent_id: "C", component_id: "D", qty_per_unit: 0.1 },
    ];
    expect(lowestLevelRequirements("A", deep).get("D")).toBe(0.6);
  });

  it("does not loop forever on a cycle", () => {
    const cyclic = [
      { id: "a", parent_id: "A", component_id: "B", qty_per_unit: 1 },
      { id: "b", parent_id: "B", component_id: "A", qty_per_unit: 1 },
    ];
    expect(explodeStructure("A", cyclic)).toHaveLength(1);
  });

  it("finds where a component is used and its low-level code", () => {
    expect(whereUsed("FOAM", lines).map((l) => l.parent_id).sort()).toEqual(["BACK", "SEAT"]);
    const codes = lowLevelCodes(["CHAIR", "SEAT", "BACK", "CASTOR", "FOAM", "FABRIC"], lines);
    expect(Object.fromEntries(codes)).toEqual({ CHAIR: 0, SEAT: 1, BACK: 1, CASTOR: 1, FOAM: 2, FABRIC: 2 });
  });
});
