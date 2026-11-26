"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ShieldCheckIcon } from "lucide-react";
import { useMemo } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/data/empty-state";
import { SectionCard } from "@/components/data/section-card";
import { Kpi, KpiRow } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mondayOf, toIsoDate, weekLabel } from "@/lib/dates";
import { formatNumber, formatPercent } from "@/lib/format";
import { measuredCycleTime, qualitySummary } from "@/lib/planning/shop-floor";
import type { Batch, Product, ProductionOrder, Routing } from "@/lib/types";

export function QualityView({ products, orders, batches, routings }: { products: Product[]; orders: ProductionOrder[]; batches: Batch[]; routings: Routing[] }) {
  const orderById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const overall = qualitySummary(batches);

  const perProduct = products
        .map((p) => {
          const own = batches.filter((b) => orderById.get(b.order_id)?.product_id === p.id);
          const routing = routings.find((r) => r.product_id === p.id);
          return { product: p, summary: qualitySummary(own), cycle: measuredCycleTime(own), standard: routing?.standard_cycle_time_min ?? null, batches: own.length };
        })
        .filter((r) => r.batches > 0);

  const trend = useMemo(() => {
    const weeks = new Map<string, Batch[]>();
    for (const b of batches) {
      const w = toIsoDate(mondayOf(new Date(b.started_at)));
      weeks.set(w, [...(weeks.get(w) ?? []), b]);
    }
    return [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([w, list]) => {
        const q = qualitySummary(list);
        return { label: weekLabel(w), produced: q.produced, scrapRate: q.scrapRate === null ? null : q.scrapRate * 100, fpy: q.firstPassYield === null ? null : q.firstPassYield * 100 };
      });
  }, [batches]);

  if (batches.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheckIcon}
        title="No batches recorded yet"
        actions={
          <Button asChild className="h-9">
            <Link href="/app/orders">Go to Production Orders</Link>
          </Button>
        }
      >
        Quality figures come from the batches you record on production orders: units produced, defective, reworked (second
        pass) and scrapped.
      </EmptyState>
    );
  }

  const pct = (x: number | null) => (x === null ? "–" : formatPercent(x));

  return (
    <div className="grid gap-4">
      <KpiRow columns={5}>
        <Kpi label="Units produced" value={formatNumber(overall.produced)} note={`${batches.length} batches`} />
        <Kpi label="Conforming" value={formatNumber(overall.conforming)} note="produced − defective + second pass" tone="success" />
        <Kpi label="First-pass yield" value={pct(overall.firstPassYield)} note="good at first inspection" tone="brand" />
        <Kpi label="Scrap rate" value={pct(overall.scrapRate)} note={`${formatNumber(overall.scrapped)} units scrapped`} tone={overall.scrapRate !== null && overall.scrapRate > 0.05 ? "warning" : undefined} />
        <Kpi label="Rework rate" value={pct(overall.reworkRate)} note={overall.pendingRework ? `${formatNumber(overall.pendingRework)} awaiting rework` : "second pass ÷ produced"} />
      </KpiRow>

      <SectionCard title="By product" description="Measured scrap rate and cycle time from batches, next to the values used for planning.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-[13px]">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-3 py-2 text-right font-medium">Produced</th>
                <th className="px-3 py-2 text-right font-medium">Defective</th>
                <th className="px-3 py-2 text-right font-medium">2nd pass</th>
                <th className="px-3 py-2 text-right font-medium">Scrapped</th>
                <th className="px-3 py-2 text-right font-medium">Conforming</th>
                <th className="px-3 py-2 text-right font-medium">FPY</th>
                <th className="px-3 py-2 text-right font-medium">Scrap rate</th>
                <th className="px-3 py-2 text-right font-medium">Planned scrap</th>
                <th className="px-4 py-2 text-right font-medium">Cycle time (measured / standard)</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {perProduct.map(({ product, summary: s, cycle, standard }) => {
                const drift = s.scrapRate !== null && Math.abs(s.scrapRate - product.expected_scrap_rate) > 0.01 && s.produced >= 50;
                return (
                  <tr key={product.id} className="border-t border-border">
                    <td className="px-4 py-2">
                      {product.code} <span className="font-sans text-muted-foreground">{product.name}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{formatNumber(s.produced)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(s.defective)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(s.secondPass)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(s.scrapped)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatNumber(s.conforming)}</td>
                    <td className="px-3 py-2 text-right">{pct(s.firstPassYield)}</td>
                    <td className="px-3 py-2 text-right">
                      {pct(s.scrapRate)}
                      {drift ? <Badge className="ml-2 bg-warning-soft font-sans text-warning">Update plan value</Badge> : null}
                    </td>
                    <td className="px-3 py-2 text-right text-muted-foreground">{formatPercent(product.expected_scrap_rate)}</td>
                    <td className="px-4 py-2 text-right">
                      {cycle === null ? "–" : `${formatNumber(cycle, 2)} min`} / {standard === null ? "–" : `${formatNumber(standard, 2)} min`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          &ldquo;Update plan value&rdquo; appears when the measured scrap rate differs from the product&apos;s expected scrap rate by more than 1
          point over at least 50 units. Edit it on the Products page so new orders start the right number of units.
        </p>
      </SectionCard>

      {trend.length > 1 ? (
        <SectionCard title="Weekly trend" description="Units produced (bars) with first-pass yield and scrap rate (%)" bodyClassName="px-2 pt-4 pb-2">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                <YAxis yAxisId="u" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={44} />
                <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={36} unit="%" />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }} formatter={(v, n) => [n === "produced" ? formatNumber(Number(v)) : `${formatNumber(Number(v), 1)}%`, n === "produced" ? "Produced" : n === "fpy" ? "First-pass yield" : "Scrap rate"]} />
                <Bar yAxisId="u" dataKey="produced" fill="var(--chart-5)" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                <Line yAxisId="p" dataKey="fpy" stroke="var(--chart-3)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                <Line yAxisId="p" dataKey="scrapRate" stroke="var(--destructive)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      ) : null}

      <HowCalculated>
        <Formula label="Conforming units" formula="Conforming = Produced − Defective + Second pass" substituted={`${overall.produced} − ${overall.defective} + ${overall.secondPass}`} result={formatNumber(overall.conforming)} />
        <Formula label="First-pass yield" formula="FPY = (Produced − Defective) ÷ Produced × 100" />
        <Formula label="Scrap rate" formula="Scrap rate = (Units scrapped ÷ Total units produced) × 100" />
        <Formula label="Rework rate" formula="Rework rate = Second pass ÷ Produced × 100" />
        <Formula label="Cycle time (measured)" formula="Σ (batch finish − batch start − setup time) ÷ Σ units produced" />
        <p className="text-muted-foreground">
          The original data sheet subtracted scrapped units and added second-pass units, which counted reworked units twice and
          ignored defective units. These are the corrected formulas.
        </p>
      </HowCalculated>
    </div>
  );
}
