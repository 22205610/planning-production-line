"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionCard } from "@/components/data/section-card";
import { FormMessage } from "@/components/forms/form-message";
import { ControlBar, ControlSelect, HORIZON_OPTIONS, Kpi, KpiRow, Segmented } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { MrpTable } from "@/components/planning/mrp-table";
import { Badge } from "@/components/ui/badge";
import { weekLabel } from "@/lib/dates";
import { formatMoney, formatNumber } from "@/lib/format";
import { compareMethods, METHOD_NAMES, type LotSizingMethod } from "@/lib/planning/lot-sizing";
import { lotSizingInputFor, planProduct, planningWeeks, plannedProducts, productForecast, type PlanningData } from "@/lib/planning/model";

const METHODS: LotSizingMethod[] = ["L4L", "EOQ", "FPR", "SM", "WW"];

export function ScheduleView({ data }: { data: PlanningData }) {
  const products = useMemo(() => plannedProducts(data), [data]);
  const [productId, setProductId] = useState(() => products[0].id);
  const [method, setMethod] = useState<LotSizingMethod>("L4L");
  const [fpr, setFpr] = useState(3);
  const [horizon, setHorizon] = useState(12);
  const product = useMemo(() => products.find((p) => p.id === productId)!, [products, productId]);
  const currency = data.settings.currency;
  const weeks = planningWeeks(data.firstWeek, horizon);

  const pf = useMemo(() => productForecast(data, productId, horizon), [data, productId, horizon]);
  const plan = useMemo(() => planProduct(data, product, pf.grossRequirements, method, fpr), [data, product, pf.grossRequirements, method, fpr]);
  const comparison = useMemo(
    () => compareMethods(lotSizingInputFor(product, data.settings, pf.grossRequirements, "L4L", fpr)),
    [product, data.settings, pf.grossRequirements, fpr],
  );
  const r = plan.result;
  const firstOrder = r?.periods.find((p) => p.plannedReceipt > 0);
  const firstOrderIndex = firstOrder ? firstOrder.period - 1 : -1;
  const prevOnHand = firstOrderIndex > 0 ? r!.periods[firstOrderIndex - 1].projectedOnHand : product.opening_stock;

  const chartData = r
    ? r.periods.map((p, i) => ({ label: weekLabel(weeks[i]), receipt: p.plannedReceipt, demand: p.grossRequirement, onHand: p.projectedOnHand }))
    : [];

  return (
    <div className="grid gap-4">
      <ControlBar>
        <ControlSelect
          id="sch-product"
          label="Product"
          value={productId}
          onChange={setProductId}
          options={products.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
          className="w-full sm:w-64"
        />
        <Segmented
          label="Lot-sizing method"
          value={method}
          onChange={setMethod}
          options={METHODS.map((m) => ({
            value: m,
            label: m,
            badge:
              comparison.cheapest === m ? (
                <span className="rounded bg-success px-1 text-[10px] font-semibold text-white">Best</span>
              ) : undefined,
          }))}
        />
        {method === "FPR" ? (
          <ControlSelect
            id="sch-fpr"
            label="Weeks per order (P)"
            value={String(fpr)}
            onChange={(v) => setFpr(Number(v))}
            options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} weeks` }))}
            className="w-36"
          />
        ) : null}
        <ControlSelect id="sch-horizon" label="Horizon" value={String(horizon)} onChange={(v) => setHorizon(Number(v))} options={HORIZON_OPTIONS} className="w-32" />
      </ControlBar>

      {pf.error ? <FormMessage tone="error">Forecast not available: {pf.error}</FormMessage> : null}
      {plan.error ? <FormMessage tone="error">{plan.error}</FormMessage> : null}

      {r && !pf.error ? (
        <>
          <KpiRow columns={5}>
            <Kpi label="Method" value={<span className="font-sans text-base">{METHOD_NAMES[method]}{method === "FPR" ? ` (P = ${fpr})` : ""}</span>} note={comparison.cheapest === method ? "Lowest setup + holding cost" : `Cheapest is ${comparison.cheapest}`} />
            <Kpi label="Orders" value={r.orders} note={`${formatNumber(r.totals.units)} ${product.unit} in total`} />
            <Kpi label="Setup + holding" value={formatMoney(r.totals.relevantCost, currency)} note={`${formatMoney(r.totals.setupCost, currency)} + ${formatMoney(r.totals.holdingCost, currency)}`} tone="brand" />
            <Kpi label="Total cost" value={formatMoney(r.totals.totalCost, currency)} note={`incl. production ${formatMoney(r.totals.productionCost, currency)}`} />
            <Kpi
              label="Capacity alerts"
              value={r.periods.filter((p) => p.overCapacity).length}
              note={product.weekly_capacity ? `above ${formatNumber(product.weekly_capacity)} / week` : "No capacity limit set"}
              tone={r.periods.some((p) => p.overCapacity) ? "warning" : undefined}
            />
          </KpiRow>

          {r.pastDue.length > 0 || r.periods.some((p) => p.overCapacity) ? (
            <FormMessage tone="warning">
<span className="grid gap-1">
                  {r.pastDue.length > 0 ? (
                    <span>
                      Past due: {r.pastDue.map((p) => `${formatNumber(p.quantity)} ${product.unit} needed in ${weekLabel(weeks[p.receiptPeriod - 1])}`).join("; ")} should have been released before the plan starts ({product.lead_time_weeks}-week lead time). Expedite these orders.
                    </span>
                  ) : null}
                  {r.periods.some((p) => p.overCapacity) ? (
                    <span>
                      Releases above capacity in{" "}
                      {r.periods.filter((p) => p.overCapacity).map((p) => `${weekLabel(weeks[p.period - 1])} (${formatNumber(p.plannedRelease)})`).join(", ")}. Choose a method with smaller lots or level the plan in{" "}
                      <Link href="/app/insights" className="font-medium underline underline-offset-2">AI Insights</Link>.
                    </span>
                  ) : null}
                </span>
</FormMessage>
          ) : null}

          <SectionCard
            title={
              <span className="flex flex-wrap items-center gap-2">
                MRP record · <span className="font-mono">{product.code}</span>
                <Badge variant="secondary">Lead time {product.lead_time_weeks} wk</Badge>
                <Badge variant="secondary">Safety stock {formatNumber(product.safety_stock)}</Badge>
              </span>
            }
            description="Gross requirements are the rounded forecast. Planned order releases are offset by the lead time; orange cells exceed weekly capacity."
          >
            <MrpTable periods={r.periods} weeks={weeks} openingStock={product.opening_stock} />
          </SectionCard>

          <SectionCard title="Orders and stock" bodyClassName="px-2 pt-4 pb-2">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={20} />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }} formatter={(v, n) => [formatNumber(Number(v)), n === "receipt" ? "Planned receipt" : n === "demand" ? "Gross requirement" : "Projected on hand"]} />
                  <Legend formatter={(v) => (v === "receipt" ? "Planned receipt" : v === "demand" ? "Gross requirement" : "Projected on hand")} wrapperStyle={{ fontSize: 12 }} />
                  {product.safety_stock > 0 ? <ReferenceLine y={product.safety_stock} stroke="var(--success)" strokeDasharray="4 4" label={{ value: "Safety stock", fill: "var(--success)", fontSize: 11, position: "insideTopRight" }} /> : null}
                  <Bar dataKey="receipt" fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  <Line dataKey="demand" stroke="var(--chart-5)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  <Line dataKey="onHand" stroke="var(--chart-2)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <HowCalculated>
            <Formula label="Net requirement each week" formula="NR_t = max(0, GR_t + SS − (OH_{t−1} + SR_t))" />
            {firstOrder ? (
              <Formula
                label={`First order: ${weekLabel(weeks[firstOrderIndex])}`}
                formula={`NR_${firstOrder.period} = max(0, ${firstOrder.grossRequirement} + ${product.safety_stock} − (${prevOnHand} + ${firstOrder.scheduledReceipt}))`}
                result={`${formatNumber(firstOrder.netRequirement)} ${product.unit} → planned receipt ${formatNumber(firstOrder.plannedReceipt)}`}
              />
            ) : null}
            <Formula label="Projected on hand" formula="OH_t = OH_{t−1} + SR_t + POR_t − GR_t" />
            {method === "EOQ" && r.eoq ? (
              <Formula
                label="Economic order quantity"
                formula="Q* = √(2 × D × S ÷ H)"
                substituted={`√(2 × ${formatNumber(r.eoq.annualDemand, 2)} × ${product.setup_cost} ÷ ${product.holding_cost_year}) = ${formatNumber(r.eoq.qStar, 2)}`}
                result={`${formatNumber(r.eoq.orderQuantity)} ${product.unit} (${data.settings.eoq_rounding === "up" ? "rounded up" : "rounded"}${data.settings.eoq_use_multiples ? ", multiples when a week needs more" : ""})`}
              />
            ) : null}
            {method === "EOQ" && r.eoq && data.settings.eoq_cap_at_capacity ? (
              <p>
                Orders are capped at the weekly capacity
                {product.weekly_capacity ? ` of ${formatNumber(product.weekly_capacity)}` : " (this product has no capacity limit, so nothing is capped)"}, but never below the
                week&apos;s net requirement. {r.eoq.cappedOrders > 0 ? `${r.eoq.cappedOrders} order${r.eoq.cappedOrders > 1 ? "s were" : " was"} capped.` : "No order needed capping."}
              </p>
            ) : null}
            {method === "FPR" ? <p>Each order covers the net requirements of {fpr} consecutive weeks, starting in a week that needs stock.</p> : null}
            {method === "SM" ? <p>Silver-Meal extends each order to the next week while the average setup + holding cost per week covered keeps falling, and stops at the first increase.</p> : null}
            {method === "WW" ? <p>Wagner-Whitin checks every way of grouping weeks into orders with dynamic programming and keeps the cheapest; its setup + holding cost is the lowest possible.</p> : null}
            <Formula
              label="Costs"
              formula={`Setup = ${r.orders} orders × ${formatMoney(product.setup_cost, currency)} = ${formatMoney(r.totals.setupCost, currency)}`}
            />
            <Formula
              formula={`Holding = Σ ${data.settings.holding_cost_basis === "ending" ? "ending stock" : "(opening + ending) ÷ 2"} × h,  h = ${formatMoney(product.holding_cost_year, currency)} ÷ ${data.settings.weeks_per_year} = ${formatMoney(r.holdingCostPerWeek, currency, 4)} per unit-week`}
              result={formatMoney(r.totals.holdingCost, currency)}
            />
          </HowCalculated>
        </>
      ) : null}
    </div>
  );
}
