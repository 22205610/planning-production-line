/**
 * Bill-of-materials helpers (pure functions, no database access).
 *
 * explodeStructure walks the BOM from a product down to its lowest-level items and
 * returns every line with its level and the quantity needed per ONE unit of the top
 * product (the product of the quantities along the path). Cycles cannot be saved in
 * the database, but the walk still guards against them.
 */

export type BomLine = { id: string; parent_id: string; component_id: string; qty_per_unit: number };

export type StructureNode = {
  /** BOM line id (unique per path step) */
  lineId: string;
  productId: string;
  parentId: string;
  level: number;
  qtyPerParent: number;
  /** Quantity of this item needed for one unit of the top product. */
  qtyPerTop: number;
  hasChildren: boolean;
};

export function childrenIndex(lines: BomLine[]): Map<string, BomLine[]> {
  const index = new Map<string, BomLine[]>();
  for (const line of lines) {
    const list = index.get(line.parent_id) ?? [];
    list.push(line);
    index.set(line.parent_id, list);
  }
  return index;
}

/** Multiplies quantities and rounds away floating-point noise (BOM quantities have at most 4 decimals). */
function multiply(a: number, b: number): number {
  return Math.round(a * b * 1e8) / 1e8;
}

export function explodeStructure(
  topId: string,
  lines: BomLine[],
  order: (a: BomLine, b: BomLine) => number = () => 0,
): StructureNode[] {
  const index = childrenIndex(lines);
  const result: StructureNode[] = [];

  const walk = (parentId: string, level: number, multiplier: number, path: Set<string>) => {
    const children = [...(index.get(parentId) ?? [])].sort(order);
    for (const line of children) {
      if (path.has(line.component_id)) continue; // defensive cycle guard
      const qtyPerTop = multiply(multiplier, line.qty_per_unit);
      const hasChildren = (index.get(line.component_id)?.length ?? 0) > 0;
      result.push({
        lineId: line.id,
        productId: line.component_id,
        parentId,
        level,
        qtyPerParent: line.qty_per_unit,
        qtyPerTop,
        hasChildren,
      });
      if (hasChildren) {
        walk(line.component_id, level + 1, qtyPerTop, new Set([...path, line.component_id]));
      }
    }
  };

  walk(topId, 1, 1, new Set([topId]));
  return result;
}

/**
 * Total quantity of each lowest-level item (no components of its own) needed for one
 * unit of the top product, summed over every path where it appears.
 */
export function lowestLevelRequirements(topId: string, lines: BomLine[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const node of explodeStructure(topId, lines)) {
    if (!node.hasChildren) {
      totals.set(node.productId, Math.round(((totals.get(node.productId) ?? 0) + node.qtyPerTop) * 1e8) / 1e8);
    }
  }
  return totals;
}

/** Products that directly use `productId` as a component. */
export function whereUsed(productId: string, lines: BomLine[]): BomLine[] {
  return lines.filter((l) => l.component_id === productId);
}

/** Low-level code: the deepest level at which each product appears in any BOM (0 = top only). */
export function lowLevelCodes(productIds: string[], lines: BomLine[]): Map<string, number> {
  const codes = new Map<string, number>(productIds.map((id) => [id, 0]));
  const index = childrenIndex(lines);
  const visit = (id: string, level: number, path: Set<string>) => {
    for (const line of index.get(id) ?? []) {
      if (path.has(line.component_id)) continue;
      if ((codes.get(line.component_id) ?? 0) < level + 1) codes.set(line.component_id, level + 1);
      visit(line.component_id, level + 1, new Set([...path, line.component_id]));
    }
  };
  const isComponent = new Set(lines.map((l) => l.component_id));
  for (const id of productIds) if (!isComponent.has(id)) visit(id, 0, new Set([id]));
  return codes;
}
