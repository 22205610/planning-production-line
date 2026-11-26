"use client";

import { TrophyIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionCard } from "@/components/data/section-card";
import { FormMessage } from "@/components/forms/form-message";
import { ControlBar, ControlSelect, HORIZON_OPTIONS } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { compareMethods, METHOD_NAMES } from "@/lib/planning/lot-sizing";
import { lotSizingInputFor, plannedProducts, productForecast, type PlanningData } from "@/lib/planning/model";
import { cn } from "@/lib/utils";

export function CostAnalysisView({ data }: { data: PlanningData }) {
  const products = useMemo(() => plannedProducts(data), [data]);
  const [productId, setProductId] = useState(() => products[0].id);
  const [horizon, setHorizon] = useState(12);
  const [fpr, setFpr] = useState(3);
  const currency = data.settings.currency;

  const all = useMemo(
    () =>
      products.map((p) => {
        const pf = productForecast(data, p.id, horizon);
        return {
          product: p,
          error: pf.error,
          comparison: pf.error ? null : compareMethods(lotSizingInputFor(p, data.settings, pf.grossRequirements, "L4L", fpr)),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, horizon, fpr],
  );
  const selected = all.find((a) => a.product.id === productId)!;
  const c = selected.comparison;
  const l4l = c?.results.find((r) => r.method === "L4L");
  const best = c?.results.find((r) => r.method === c.cheapest);
  const saving = l4l && best ? l4l.totals.relevantCost - best.totals.relevantCost : 0;

  const chartData = c?.results.map((r) => ({ method: r.method, setup: r.totals.setupCost, holding: r.totals.holdingCost })) ?? [];

  return (
    <div className="grid gap-4">
      <ControlBar>
        <ControlSelect
          id="ca-product"
          label="Product"
          value={productId}
          onChange={setProductId}
          options={products.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
          className="w-full sm:w-64"
        />
        <ControlSelect id="ca-horizon" label="Horizon" value={String(horizon)} onChange={(v) => setHorizon(Number(v))} options={HORIZON_OPTIONS} className="w-32" />
        <ControlSelect
          id="ca-fpr"
          label="FPR period (P)"
          value={String(fpr)}
          onChange={(v) => setFpr(Number(v))}
          options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} weeks` }))}
          className="w-36"
        />
      </ControlBar>

      {selected.error ? <FormMessage tone="error">Forecast not available: {selected.error}</FormMessage> : null}

      {c && best && l4l ? (
        <>
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-success/30 bg-success-soft/60 px-4 py-3">
            <span className="grid size-10 place-items-center rounded-full bg-success text-white">
              <TrophyIcon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {METHOD_NAMES[best.method]}
                {best.method === "FPR" ? ` (P = ${fpr})` : ""} is the cheapest plan for {selected.product.code}
              </p>
              <p className="text-[13px] text-muted-foreground">
                Setup + holding {formatMoney(best.totals.relevantCost, currency)} over {horizon} weeks
                {saving > 0
                  ? `, ${formatMoney(saving, currency)} (${formatPercent(saving / l4l.totals.relevantCost)}) less than Lot-for-Lot.`
                  : ", the same as Lot-for-Lot."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <SectionCard title="Method comparison" description="Same forecast, same parameters. Ranked by setup + holding cost.">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-[13px]">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-4 py-2 font-medium">Method</th>
                      <th className="px-3 py-2 text-right font-medium">Orders</th>
                      <th className="px-3 py-2 text-right font-medium">Units</th>
                      <th className="px-3 py-2 text-right font-medium">Setup</th>
                      <th className="px-3 py-2 text-right font-medium">Holding</th>
                      <th className="px-3 py-2 text-right font-medium">Setup + holding</th>
                      <th className="px-3 py-2 text-right font-medium">Production</th>
                      <th className="px-4 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular">
                    {[...c.results]
                      .sort((a, b) => a.totals.relevantCost - b.totals.relevantCost)
                      .map((r) => (
                        <tr key={r.method} className={cn("border-b border-border/60 last:border-0", r.method === best.method && "bg-success-soft/50")}>
                          <td className="px-4 py-2 font-sans">
                            <span className="font-medium">{METHOD_NAMES[r.method]}</span>
                            {r.method === best.method ? <Badge className="ml-2 bg-success text-white">Cheapest</Badge> : null}
                          </td>
                          <td className="px-3 py-2 text-right">{r.orders}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(r.totals.units)}</td>
                          <td className="px-3 py-2 text-right">{formatMoney(r.totals.setupCost, currency)}</td>
                          <td className="px-3 py-2 text-right">{formatMoney(r.totals.holdingCost, currency)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{formatMoney(r.totals.relevantCost, currency)}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{formatMoney(r.totals.productionCost, currency)}</td>
                          <td className="px-4 py-2 text-right">{formatMoney(r.totals.totalCost, currency)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {Object.keys(c.errors).length > 0 ? (
                <p className="border-t border-border px-4 py-2.5 text-xs text-destructive">
                  {Object.entries(c.errors).map(([m, e]) => `${m}: ${e}`).join(" ")}
                </p>
              ) : null}
            </SectionCard>

            <SectionCard title="Setup vs holding" description="Fewer, larger orders save setups but hold more stock." bodyClassName="px-2 pt-4 pb-2">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="method" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                    <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => formatNumber(Number(v))} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }} formatter={(v, n) => [formatMoney(Number(v), currency), n === "setup" ? "Setup" : "Holding"]} />
                    <Legend formatter={(v) => (v === "setup" ? "Setup" : "Holding")} wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="setup" stackId="c" fill="var(--chart-2)" isAnimationActive={false} />
                    <Bar dataKey="holding" stackId="c" fill="var(--chart-1)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>
        </>
      ) : null}

      <SectionCard title="All products" description={`Cheapest method for every product with demand, over the next ${horizon} weeks.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Cheapest method</th>
                <th className="px-3 py-2 text-right font-medium">Setup + holding</th>
                <th className="px-3 py-2 text-right font-medium">Lot-for-Lot</th>
                <th className="px-4 py-2 text-right font-medium">Saving</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {all.map(({ product, comparison, error }) => {
                const b = comparison?.results.find((r) => r.method === comparison.cheapest);
                const l = comparison?.results.find((r) => r.method === "L4L");
                return (
                  <tr key={product.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2">
                      <button className="font-medium hover:underline" onClick={() => setProductId(product.id)}>
                        {product.code}
                      </button>{" "}
                      <span className="font-sans text-muted-foreground">{product.name}</span>
                    </td>
                    {b && l ? (
                      <>
                        <td className="px-3 py-2 font-sans">{METHOD_NAMES[b.method]}</td>
                        <td className="px-3 py-2 text-right">{formatMoney(b.totals.relevantCost, currency)}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{formatMoney(l.totals.relevantCost, currency)}</td>
                        <td className="px-4 py-2 text-right text-success">{formatMoney(l.totals.relevantCost - b.totals.relevantCost, currency)}</td>
                      </>
                    ) : (
                      <td colSpan={4} className="px-3 py-2 font-sans text-xs text-muted-foreground">
                        {error}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <HowCalculated>
        <Formula label="Setup cost" formula="Setup = number of orders × S" />
        <Formula label="Holding cost" formula={`Holding = Σ ${data.settings.holding_cost_basis === "ending" ? "ending stock_t" : "(opening_t + ending_t) ÷ 2"} × H ÷ ${data.settings.weeks_per_year}`} />
        <Formula label="Production cost" formula="Production = Σ planned receipts × unit cost" />
        <p className="text-muted-foreground">
          Methods are ranked on setup + holding cost, the cost that lot sizing changes. Production cost is the same for every method
          that makes exactly what is needed; EOQ can make extra units, which stay in stock at the end of the horizon and are counted
          in its holding cost. Wagner-Whitin always has the lowest possible setup + holding cost, so if another method ties with it,
          that method is optimal too.
        </p>
      </HowCalculated>
    </div>
  );
}
