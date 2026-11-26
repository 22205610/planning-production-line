"use client";

import { ChevronDownIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { SectionCard } from "@/components/data/section-card";
import { FormMessage } from "@/components/forms/form-message";
import { Kpi, KpiRow } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { MrpTable } from "@/components/planning/mrp-table";
import { PlanOptionsBar, usePlanOptions } from "@/components/planning/plan-options";
import { Badge } from "@/components/ui/badge";
import { weekLabel } from "@/lib/dates";
import { formatMoney, formatNumber } from "@/lib/format";
import { METHOD_NAMES } from "@/lib/planning/lot-sizing";
import { buildPlan, type PlanningData } from "@/lib/planning/model";
import { PRODUCT_TYPE_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MrpView({ data }: { data: PlanningData }) {
  const [options, setOptions] = usePlanOptions();
  const plan = useMemo(() => buildPlan(data, options), [data, options]);
  const [open, setOpen] = useState<Set<string>>(() => new Set(plan.mrp.slice(0, 1).map((r) => r.item.id)));
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const currency = data.settings.currency;

  const pastDue = plan.mrp.filter((r) => r.result.pastDue.length > 0);
  const totalCost = plan.mrp.reduce((s, r) => s + r.result.totals.relevantCost, 0);
  const levels = [...new Set(plan.mrp.map((r) => r.lowLevelCode))].sort((a, b) => a - b);

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="grid gap-4">
      <PlanOptionsBar value={options} onChange={setOptions} />
      {plan.mrpError ? <FormMessage tone="error">{plan.mrpError}</FormMessage> : null}

      <KpiRow columns={4}>
        <Kpi label="Items planned" value={plan.mrp.length} note={`${levels.length} BOM level${levels.length === 1 ? "" : "s"}`} />
        <Kpi label="Planned orders" value={plan.mrp.reduce((s, r) => s + r.result.orders, 0)} note={`over ${options.horizon} weeks`} />
        <Kpi label="Setup + holding, all items" value={formatMoney(totalCost, currency)} tone="brand" />
        <Kpi label="Past-due items" value={pastDue.length} note={pastDue.length ? "Need expediting" : "None"} tone={pastDue.length ? "warning" : "success"} />
      </KpiRow>

      {pastDue.length > 0 ? (
        <FormMessage tone="warning">
<span>
              Past due: {pastDue.map((r) => `${r.item.code} (${formatNumber(r.result.pastDue.reduce((s, x) => s + x.quantity, 0))})`).join(", ")}.
              These orders should have been released before the plan starts because of their lead time. Their component
              requirements are added to the first week.
            </span>
</FormMessage>
      ) : null}

      <SectionCard title="Summary" description="Every item, from top-level products (level 0) down to raw materials.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[13px]">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">Item</th>
                <th className="px-3 py-2 text-right font-medium">Level</th>
                <th className="px-3 py-2 font-medium">Method</th>
                <th className="px-3 py-2 text-right font-medium">Gross req.</th>
                <th className="px-3 py-2 text-right font-medium">Planned</th>
                <th className="px-3 py-2 text-right font-medium">Orders</th>
                <th className="px-3 py-2 font-medium">First release</th>
                <th className="px-4 py-2 text-right font-medium">Setup + holding</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {plan.mrp.map((r) => {
                const first = r.result.periods.find((p) => p.plannedRelease > 0);
                const gross = r.result.periods.reduce((s, p) => s + p.grossRequirement, 0);
                return (
                  <tr key={r.item.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2">
                      <a href={`#mrp-${r.item.id}`} onClick={() => setOpen((s) => new Set(s).add(r.item.id))} className="font-medium hover:underline">
                        {r.item.code}
                      </a>{" "}
                      <span className="font-sans text-muted-foreground">{byId.get(r.item.id)?.name}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{r.lowLevelCode}</td>
                    <td className="px-3 py-2 font-sans">{r.result.method}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(gross)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(r.result.totals.units)}</td>
                    <td className="px-3 py-2 text-right">{r.result.orders}</td>
                    <td className="px-3 py-2 font-sans">
                      {r.result.pastDue.length ? (
                        <Badge className="bg-warning-soft text-warning">Past due</Badge>
                      ) : first ? (
                        weekLabel(plan.weeks[first.period - 1])
                      ) : (
                        <span className="text-muted-foreground">None needed</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.result.totals.relevantCost, currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {levels.map((level) => (
        <div key={level} className="grid gap-3">
          <h2 className="text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">
            Level {level} {level === 0 ? "· products with demand" : ""}
          </h2>
          {plan.mrp
            .filter((r) => r.lowLevelCode === level)
            .map((r) => {
              const product = byId.get(r.item.id)!;
              const isOpen = open.has(r.item.id);
              return (
                <section key={r.item.id} id={`mrp-${r.item.id}`} className="scroll-mt-20 rounded-lg border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => toggle(r.item.id)}
                    aria-expanded={isOpen}
                    className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left"
                  >
                    <span className="font-mono text-sm font-semibold">{r.item.code}</span>
                    <span className="text-sm text-muted-foreground">{product.name}</span>
                    <Badge variant="secondary">{PRODUCT_TYPE_LABEL[product.type]}</Badge>
                    <Badge variant="secondary">{METHOD_NAMES[r.result.method]}</Badge>
                    <Badge variant="secondary">LT {r.item.leadTimeWeeks} wk</Badge>
                    {r.result.pastDue.length ? <Badge className="bg-warning-soft text-warning">Past due</Badge> : null}
                    <span className="ml-auto font-mono text-xs text-muted-foreground tabular">
                      {r.result.orders} orders · {formatNumber(r.result.totals.units)} {product.unit}
                    </span>
                    <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  </button>
                  {isOpen ? (
                    <div className="border-t border-border">
                      {r.sources.length > 0 ? (
                        <p className="px-4 pt-3 text-xs text-muted-foreground">
                          Gross requirement = {r.sources.map((s) => {
                            const parent = byId.get(s.parentId);
                            const qty = data.bom.find((b) => b.parent_id === s.parentId && b.component_id === r.item.id)?.qty_per_unit;
                            return `${parent?.code} releases × ${formatNumber(qty ?? 0, 4)}`;
                          }).join(" + ")}
                          {r.sources.some((s) => s.quantities.some((q) => !Number.isInteger(q))) ? ", rounded up to whole units" : ""}
                          {r.pastDueRequirement ? `; ${formatNumber(r.pastDueRequirement)} past-due requirement added to week 1` : ""}.
                        </p>
                      ) : (
                        <p className="px-4 pt-3 text-xs text-muted-foreground">Gross requirement = forecast demand (rounded).</p>
                      )}
                      <MrpTable periods={r.result.periods} weeks={plan.weeks} openingStock={r.item.openingStock} showScheduled={false} compact />
                    </div>
                  ) : null}
                </section>
              );
            })}
        </div>
      ))}

      <HowCalculated>
        <Formula label="Component gross requirement" formula="GR_t(component) = Σ parents [ planned order release_t(parent) × quantity per unit ]" />
        <Formula label="Then, for each item" formula="NR_t = max(0, GR_t + SS − OH_{t−1});  planned receipt by the item's method;  release = receipt week − lead time" />
        <p className="text-muted-foreground">
          Items are planned level by level (low-level code), so every parent is planned before its components. Fractional
          quantities such as 0.8 m of fabric are summed exactly and rounded up to whole units per week, so a plan never
          under-supplies. All steps of an order are assumed to happen in its release week.
        </p>
      </HowCalculated>
    </div>
  );
}
