"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ArrowUpRightIcon, NetworkIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/data/confirm-dialog";
import { EmptyState } from "@/components/data/empty-state";
import { FormDialog } from "@/components/data/form-dialog";
import { NumberInput, SelectField } from "@/components/data/inputs";
import { SectionCard } from "@/components/data/section-card";
import { Field } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteBomItem, saveBomItem } from "@/lib/actions/master-data";
import { formatMoney, formatNumber } from "@/lib/format";
import { explodeStructure, lowestLevelRequirements, whereUsed } from "@/lib/planning/bom";
import { PRODUCT_TYPE_LABEL, type BomItem, type Product } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TYPE_BADGE } from "../products/products-view";

export function BomView({ products, bom, currency }: { products: Product[]; bom: BomItem[]; currency: string }) {
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const parents = useMemo(() => products.filter((p) => p.type !== "raw"), [products]);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => parents.find((p) => p.type === "finished")?.id ?? parents[0]?.id ?? null,
  );
  const [query, setQuery] = useState("");
  const [lineDialog, setLineDialog] = useState<{ open: boolean; line: BomItem | null }>({ open: false, line: null });
  const [deleting, setDeleting] = useState<BomItem | null>(null);

  const selected = selectedId ? byId.get(selectedId) ?? null : null;
  const byCode = (a: { component_id: string }, b: { component_id: string }) =>
    (byId.get(a.component_id)?.code ?? "").localeCompare(byId.get(b.component_id)?.code ?? "");

  const direct = useMemo(
    () => (selected ? bom.filter((l) => l.parent_id === selected.id).sort(byCode) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bom, selected],
  );
  const structure = useMemo(() => (selected ? explodeStructure(selected.id, bom, byCode) : []), [bom, selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const lowest = useMemo(() => (selected ? lowestLevelRequirements(selected.id, bom) : new Map<string, number>()), [bom, selected]);
  const usedIn = useMemo(() => (selected ? whereUsed(selected.id, bom) : []), [bom, selected]);

  const materialCost = [...lowest.entries()].reduce((sum, [id, qty]) => sum + qty * (byId.get(id)?.unit_cost ?? 0), 0);

  if (products.length === 0) {
    return (
      <EmptyState
        icon={NetworkIcon}
        title="Add products first"
        actions={
          <Button asChild className="h-9">
            <Link href="/app/products">Go to Products</Link>
          </Button>
        }
      >
        A bill of materials links products together, so you need at least one finished product and one component.
      </EmptyState>
    );
  }

  const parentList = parents.filter((p) => {
    const q = query.trim().toLowerCase();
    return !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
  });
  // Products that already contain the selected one (directly or further up) cannot be its components:
  // that would make the BOM loop back on itself, which the database rejects.
  const ancestors = new Set<string>();
  if (selected) {
    const stack = [selected.id];
    while (stack.length) {
      const id = stack.pop()!;
      for (const l of bom) {
        if (l.component_id === id && !ancestors.has(l.parent_id)) {
          ancestors.add(l.parent_id);
          stack.push(l.parent_id);
        }
      }
    }
  }
  const componentOptions = products
    .filter(
      (p) =>
        selected &&
        p.id !== selected.id &&
        !ancestors.has(p.id) &&
        (lineDialog.line || !direct.some((l) => l.component_id === p.id)),
    )
    .map((p) => ({ value: p.id, label: `${p.code} · ${p.name}`, hint: PRODUCT_TYPE_LABEL[p.type] }));

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <SectionCard title="Products" description="Finished goods and components" bodyClassName="p-2">
        <div className="relative mb-2">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search products"
            className="h-8 bg-card pl-8"
          />
        </div>
        <ul className="grid max-h-[60dvh] gap-0.5 overflow-y-auto" role="listbox" aria-label="Choose a product">
          {parentList.map((p) => {
            const n = bom.filter((l) => l.parent_id === p.id).length;
            const active = p.id === selectedId;
            return (
              <li key={p.id}>
                <button
                  role="option"
                  aria-selected={active}
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                    active ? "bg-brand-soft text-foreground" : "hover:bg-muted",
                  )}
                >
                  <span className="font-mono text-xs font-medium">{p.code}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{p.name}</span>
                  <span className={cn("font-mono text-xs tabular", n ? "text-foreground" : "text-muted-foreground/60")}>{n}</span>
                </button>
              </li>
            );
          })}
          {parentList.length === 0 ? <li className="px-2.5 py-4 text-sm text-muted-foreground">No match.</li> : null}
        </ul>
      </SectionCard>

      {selected ? (
        <div className="grid min-w-0 content-start gap-4">
          <SectionCard
            title={
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{selected.code}</span> {selected.name}
                <Badge variant="secondary" className={cn("font-medium", TYPE_BADGE[selected.type])}>
                  {PRODUCT_TYPE_LABEL[selected.type]}
                </Badge>
              </span>
            }
            description="Components needed for one unit"
            actions={
              <Button className="h-8" onClick={() => setLineDialog({ open: true, line: null })}>
                <PlusIcon /> Add component
              </Button>
            }
          >
            {direct.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No components yet. Add the parts and materials needed to make one {selected.name}.
              </p>
            ) : (
              <Table className="min-w-[640px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Component</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Qty per unit</TableHead>
                    <TableHead className="text-right">Unit cost</TableHead>
                    <TableHead className="text-right">Cost per unit</TableHead>
                    <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-[13px]">
                  {direct.map((line) => {
                    const c = byId.get(line.component_id);
                    if (!c) return null;
                    return (
                      <TableRow key={line.id}>
                        <TableCell>
                          <span className="font-mono font-medium">{c.code}</span>{" "}
                          <span className="text-muted-foreground">{c.name}</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={cn("font-medium", TYPE_BADGE[c.type])}>
                            {PRODUCT_TYPE_LABEL[c.type]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono tabular">
                          {formatNumber(line.qty_per_unit, 4)} <span className="text-muted-foreground">{c.unit}</span>
                        </TableCell>
                        <TableCell className="text-right font-mono tabular">{formatMoney(c.unit_cost, currency)}</TableCell>
                        <TableCell className="text-right font-mono tabular">
                          {formatMoney(line.qty_per_unit * c.unit_cost, currency)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.code}`} onClick={() => setLineDialog({ open: true, line })}>
                            <PencilIcon />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${c.code}`} onClick={() => setDeleting(line)}>
                            <Trash2Icon />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </SectionCard>

          {structure.length > 0 ? (
            <SectionCard
              title="Full structure"
              description={`Every level, with the quantity needed to make one ${selected.code}`}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Item</th>
                      <th className="px-4 py-2 text-right font-medium">Level</th>
                      <th className="px-4 py-2 text-right font-medium">Per parent</th>
                      <th className="px-4 py-2 text-right font-medium">Per 1 {selected.code}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {structure.map((node, i) => {
                      const p = byId.get(node.productId);
                      return (
                        <tr key={`${node.lineId}-${i}`} className="border-b border-border/60 last:border-0">
                          <td className="px-4 py-1.5">
                            <span className="flex items-center" style={{ paddingLeft: `${(node.level - 1) * 20}px` }}>
                              <span className="mr-2 text-muted-foreground/60" aria-hidden="true">
                                {node.level > 1 ? "└" : "•"}
                              </span>
                              <span className="font-mono font-medium">{p?.code}</span>
                              <span className="ml-2 truncate text-muted-foreground">{p?.name}</span>
                            </span>
                          </td>
                          <td className="px-4 py-1.5 text-right font-mono tabular">{node.level}</td>
                          <td className="px-4 py-1.5 text-right font-mono tabular">{formatNumber(node.qtyPerParent, 4)}</td>
                          <td className="px-4 py-1.5 text-right font-mono font-medium tabular">
                            {formatNumber(node.qtyPerTop, 4)} <span className="font-normal text-muted-foreground">{p?.unit}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border bg-muted/30 px-4 py-3 text-[13px]">
                <span className="text-muted-foreground">
                  Material cost at the lowest level (sum of quantity × unit cost of items with no components)
                </span>
                <span className="font-mono font-semibold tabular">{formatMoney(materialCost, currency)}</span>
              </div>
            </SectionCard>
          ) : null}

          <SectionCard title="Where used" description={`Products that use ${selected.code} as a component`}>
            {usedIn.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">{selected.code} is not used in any other product.</p>
            ) : (
              <ul className="divide-y divide-border">
                {usedIn.map((l) => {
                  const parent = byId.get(l.parent_id);
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                      <button className="flex items-center gap-2 text-left hover:underline" onClick={() => setSelectedId(l.parent_id)}>
                        <span className="font-mono font-medium">{parent?.code}</span>
                        <span className="text-muted-foreground">{parent?.name}</span>
                        <ArrowUpRightIcon className="size-3.5 text-muted-foreground" />
                      </button>
                      <span className="font-mono tabular">
                        {formatNumber(l.qty_per_unit, 4)} {selected.unit} each
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      ) : (
        <EmptyState icon={NetworkIcon} title="Choose a product">
          Pick a finished good or component on the left to see and edit its bill of materials.
        </EmptyState>
      )}

      {selected ? (
        <FormDialog
          open={lineDialog.open}
          onOpenChange={(open) => setLineDialog((s) => ({ ...s, open }))}
          title={lineDialog.line ? "Edit quantity" : `Add a component to ${selected.code}`}
          description={`How many units of the component are needed to make one ${selected.name}.`}
          action={saveBomItem}
          submitLabel={lineDialog.line ? "Save" : "Add component"}
          submitDisabled={!lineDialog.line && componentOptions.length === 0}
        >
          {(state) => {
            const e = state.fieldErrors ?? {};
            if (!lineDialog.line && componentOptions.length === 0) {
              return (
                <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm">
                  <p className="font-medium">There is nothing to add yet.</p>
                  <p className="text-muted-foreground">
                    A component must first exist as a product. Add the parts and raw materials of {selected.name} on the
                    Products page, with the type Component or Raw material, then come back here.
                  </p>
                  <Button asChild variant="outline" className="h-9 justify-self-start">
                    <Link href="/app/products">
                      Go to Products <ArrowUpRightIcon />
                    </Link>
                  </Button>
                </div>
              );
            }
            return (
              <div className="grid gap-4">
                <input type="hidden" name="id" value={lineDialog.line?.id ?? ""} />
                <input type="hidden" name="parent_id" value={selected.id} />
                {lineDialog.line ? <input type="hidden" name="component_id" value={lineDialog.line.component_id} /> : null}
                <Field id="component_id" label="Component" error={e.component_id}>
                  <SelectField
                    id="component_id"
                    name={lineDialog.line ? undefined : "component_id"}
                    defaultValue={lineDialog.line?.component_id}
                    disabled={!!lineDialog.line}
                    options={componentOptions}
                    placeholder="Choose a component"
                    invalid={!!e.component_id}
                  />
                </Field>
                <Field id="qty_per_unit" label="Quantity per unit" error={e.qty_per_unit} hint="Up to 4 decimals, for example 0.75 m of fabric">
                  <NumberInput
                    id="qty_per_unit"
                    name="qty_per_unit"
                    defaultValue={lineDialog.line ? String(lineDialog.line.qty_per_unit) : "1"}
                    invalid={!!e.qty_per_unit}
                  />
                </Field>
              </div>
            );
          }}
        </FormDialog>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remove this component?"
        description={`${byId.get(deleting?.component_id ?? "")?.code ?? "The component"} will no longer be part of ${selected?.code ?? "this product"}. The component itself is not deleted.`}
        confirmLabel="Remove"
        onConfirm={() => deleteBomItem(deleting!.id)}
      />
    </div>
  );
}
