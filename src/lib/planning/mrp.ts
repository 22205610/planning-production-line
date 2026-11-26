import { lowLevelCodes, type BomLine } from "./bom";
import { dec } from "./decimal";
import { LotSizingInputError, planLotSizing, type LotSizingInput, type LotSizingMethod, type LotSizingResult } from "./lot-sizing";

/*
 * Multi-level MRP explosion (PLAN.md 4.3).
 *
 * Items are planned in low-level-code order (top products first), so every parent is
 * planned before its components:
 *   component GR_t = independent demand_t + Σ over parents (parent planned release_t × qty per unit)
 * The sum is exact; it is rounded UP to whole units per week (fractional BOM quantities such as
 * 0.8 m of fabric never under-supply). Each item is then netted, lot-sized and offset by its own
 * lead time. Releases a parent needed before week 1 are reported as past due, and the matching
 * component requirements are added to week 1 so they are planned as early as possible.
 */

export type MrpItem = {
  id: string;
  code: string;
  leadTimeWeeks: number;
  safetyStock: number;
  openingStock: number;
  setupCost: number;
  holdingCostPerYear: number;
  unitCost: number;
  weeklyCapacity: number | null;
  method?: LotSizingMethod;
  fprPeriods?: number;
};

export type MrpInput = {
  items: MrpItem[];
  bom: BomLine[];
  /** Independent (external) demand per item, one value per week. Usually forecasts for finished goods. */
  independentDemand: Record<string, number[]>;
  horizon: number;
  weeksPerYear: number;
  holdingBasis: LotSizingInput["holdingBasis"];
  eoq?: LotSizingInput["eoq"];
  defaultMethod?: LotSizingMethod;
};

export type MrpRecord = {
  item: MrpItem;
  lowLevelCode: number;
  /** Dependent demand per week from each parent (before rounding), for "where from" views. */
  sources: { parentId: string; quantities: number[] }[];
  result: LotSizingResult;
  /** Component requirements that were due before week 1 and were added to week 1. */
  pastDueRequirement: number;
};

export function runMrp(input: MrpInput): { records: MrpRecord[]; order: string[] } {
  const { horizon } = input;
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const relevant = relevantItems(input);
  const codes = lowLevelCodes([...relevant], input.bom.filter((l) => relevant.has(l.parent_id) && relevant.has(l.component_id)));
  const order = [...relevant].sort(
    (a, b) => (codes.get(a) ?? 0) - (codes.get(b) ?? 0) || (byId.get(a)?.code ?? "").localeCompare(byId.get(b)?.code ?? ""),
  );

  const releases = new Map<string, number[]>();
  const pastDueReleases = new Map<string, number>();
  const records: MrpRecord[] = [];

  for (const id of order) {
    const item = byId.get(id);
    if (!item) continue;
    const exact = Array.from({ length: horizon }, (_, t) => dec(input.independentDemand[id]?.[t] ?? 0));
    let pastDueExact = dec(0);
    const sources: MrpRecord["sources"] = [];

    for (const line of input.bom.filter((l) => l.component_id === id && releases.has(l.parent_id))) {
      const parentReleases = releases.get(line.parent_id)!;
      const quantities = parentReleases.map((r, t) => {
        const q = dec(r).mul(line.qty_per_unit);
        exact[t] = exact[t].add(q);
        return q.toNumber();
      });
      const parentPastDue = pastDueReleases.get(line.parent_id) ?? 0;
      if (parentPastDue > 0) pastDueExact = pastDueExact.add(dec(parentPastDue).mul(line.qty_per_unit));
      sources.push({ parentId: line.parent_id, quantities });
    }

    const pastDueRequirement = pastDueExact.ceil().toNumber();
    const gross = exact.map((q) => q.ceil().toNumber());
    gross[0] += pastDueRequirement;

    let result: LotSizingResult;
    try {
      result = planLotSizing({
      grossRequirements: gross,
      openingStock: item.openingStock,
      safetyStock: item.safetyStock,
      leadTimeWeeks: item.leadTimeWeeks,
      setupCost: item.setupCost,
      holdingCostPerYear: item.holdingCostPerYear,
      unitCost: item.unitCost,
      weeklyCapacity: item.weeklyCapacity,
      weeksPerYear: input.weeksPerYear,
      holdingBasis: input.holdingBasis,
      method: item.method ?? input.defaultMethod ?? "L4L",
      fprPeriods: item.fprPeriods ?? 3,
      eoq: input.eoq,
      });
    } catch (error) {
      if (error instanceof LotSizingInputError) throw new LotSizingInputError(`${item.code}: ${error.message}`);
      throw error;
    }

    releases.set(id, result.periods.map((p) => p.plannedRelease));
    pastDueReleases.set(id, result.pastDue.reduce((s, x) => s + x.quantity, 0));
    records.push({ item, lowLevelCode: codes.get(id) ?? 0, sources, result, pastDueRequirement });
  }
  return { records, order };
}

/** Items with independent demand and everything below them in the BOM. */
function relevantItems(input: MrpInput): Set<string> {
  const children = new Map<string, string[]>();
  for (const l of input.bom) children.set(l.parent_id, [...(children.get(l.parent_id) ?? []), l.component_id]);
  const result = new Set<string>();
  const visit = (id: string) => {
    if (result.has(id)) return;
    result.add(id);
    for (const c of children.get(id) ?? []) visit(c);
  };
  for (const [id, demand] of Object.entries(input.independentDemand)) {
    if (demand.some((d) => d > 0)) visit(id);
  }
  return result;
}
