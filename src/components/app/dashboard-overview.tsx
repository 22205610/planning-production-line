"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ArrowRightIcon } from "lucide-react";
import { useMemo } from "react";
import { SectionCard } from "@/components/data/section-card";
import { InsightList } from "@/components/insights/insight-list";
import { Kpi, KpiRow } from "@/components/planning/controls";
import { Button } from "@/components/ui/button";
import { weekLabel } from "@/lib/dates";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { buildAdvice } from "@/lib/planning/advisor";
import { buildPlan, type PlanningData } from "@/lib/planning/model";

/** Planning summary on the dashboard: the same plan the AI Insights page uses. */
export function DashboardOverview({ data }: { data: PlanningData }) {
  const plan = useMemo(() => buildPlan(data, { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 }), [data]);
  const advice = useMemo(() => buildAdvice(data, plan), [data, plan]);
  const byId = new Map(data.products.map((p) => [p.id, p]));
  const currency = data.settings.currency;

  const cost = plan.mrp.reduce((s, r) => s + r.result.totals.relevantCost, 0);
  const overloads = plan.capacity.flatMap((c) => c.weeks).filter((w) => w.status === "over").length;
  const mapes = [...plan.forecasts.values()].map((f) => f.result?.backtest.accuracy.mape).filter((m): m is number => m != null);
  const avgMape = mapes.length ? mapes.reduce((s, m) => s + m, 0) / mapes.length : null;
  const upcoming = plan.mrp
    .flatMap((r) => r.result.periods.filter((p) => p.plannedRelease > 0 && p.period <= 2).map((p) => ({ record: r, period: p })))
    .sort((a, b) => a.period.period - b.period.period || a.record.lowLevelCode - b.record.lowLevelCode);

  return (
    <div className="grid gap-4">
      <KpiRow columns={4}>
        <Kpi label="Setup + holding, next 12 weeks" value={formatMoney(cost, currency, 0)} note={`${plan.mrp.length} items, cheapest methods`} tone="brand" />
        <Kpi label="Planned orders" value={plan.mrp.reduce((s, r) => s + r.result.orders, 0)} note={`${upcoming.length} to release in the next 2 weeks`} />
        <Kpi label="Capacity alerts" value={overloads} note="station-weeks above 100%" tone={overloads ? "warning" : "success"} />
        <Kpi label="Forecast accuracy" value={avgMape === null ? "–" : formatPercent(1 - avgMape / 100)} note={avgMape === null ? "Not enough history" : `average MAPE ${formatNumber(avgMape, 1)}%`} />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SectionCard
          title="Top insights"
          description="Most urgent first"
          actions={
            <Button asChild variant="ghost" className="h-8">
              <Link href="/app/insights">
                All insights <ArrowRightIcon />
              </Link>
            </Button>
          }
        >
          <InsightList insights={advice.insights} limit={5} />
        </SectionCard>

        <SectionCard
          title="Release soon"
          description={`Planned order releases in ${weekLabel(plan.weeks[0])} and ${weekLabel(plan.weeks[1])}`}
          actions={
            <Button asChild variant="ghost" className="h-8">
              <Link href="/app/orders">
                Orders <ArrowRightIcon />
              </Link>
            </Button>
          }
        >
          {upcoming.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Nothing to release in the next two weeks.</p>
          ) : (
            <table className="w-full text-[13px]">
              <tbody className="font-mono tabular">
                {upcoming.slice(0, 8).map(({ record, period }) => (
                  <tr key={`${record.item.id}-${period.period}`} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2">
                      {record.item.code} <span className="font-sans text-muted-foreground">{byId.get(record.item.id)?.name}</span>
                    </td>
                    <td className="px-3 py-2">{weekLabel(plan.weeks[period.period - 1])}</td>
                    <td className="px-4 py-2 text-right font-semibold">
                      {formatNumber(period.plannedRelease)} <span className="font-sans font-normal text-muted-foreground">{byId.get(record.item.id)?.unit}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
