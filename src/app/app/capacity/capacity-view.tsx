"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { FactoryIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/data/empty-state";
import { SectionCard } from "@/components/data/section-card";
import { FormMessage } from "@/components/forms/form-message";
import { Kpi, KpiRow } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { PlanOptionsBar, usePlanOptions } from "@/components/planning/plan-options";
import { Button } from "@/components/ui/button";
import { weekLabel } from "@/lib/dates";
import { formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { availableMinutesPerDay } from "@/lib/planning/capacity";
import { buildPlan, type PlanningData } from "@/lib/planning/model";
import { UTILISATION_WARNING } from "@/lib/planning/shop-floor";
import { cn } from "@/lib/utils";

function cellTone(status: "ok" | "warning" | "over", load: number) {
  if (load === 0) return "bg-muted/40 text-muted-foreground/60";
  if (status === "over") return "bg-destructive/15 text-destructive font-semibold";
  if (status === "warning") return "bg-warning-soft text-warning font-medium";
  return "bg-success-soft text-success";
}

export function CapacityView({ data }: { data: PlanningData }) {
  const [options, setOptions] = usePlanOptions();
  const plan = useMemo(() => buildPlan(data, options), [data, options]);
  const [stationId, setStationId] = useState<string | null>(data.workStations[0]?.id ?? null);
  const [week, setWeek] = useState(1);
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);

  if (data.workStations.length === 0) {
    return (
      <EmptyState
        icon={FactoryIcon}
        title="Add work stations first"
        actions={
          <Button asChild className="h-9">
            <Link href="/app/work-stations">Go to Work Stations</Link>
          </Button>
        }
      >
        Capacity planning compares the work in your plans with the time each work station has. Add work stations and
        routings (how long each product takes) first.
      </EmptyState>
    );
  }

  const routed = new Set(data.routings.map((r) => r.product_id));
  const unrouted = plan.mrp.filter((r) => r.result.orders > 0 && !routed.has(r.item.id) && byId.get(r.item.id)?.type !== "raw");
  const cells = plan.capacity.flatMap((s) => s.weeks);
  const overloads = cells.filter((c) => c.status === "over").length;
  const totalLoad = cells.reduce((s, c) => s + c.loadMinutes, 0);
  const totalCap = cells.reduce((s, c) => s + c.capacityMinutes, 0);
  const selected = plan.capacity.find((s) => s.station.id === stationId) ?? plan.capacity[0];
  const selectedCell = selected?.weeks[week - 1];
  const chartData = selected?.weeks.map((c, i) => ({ label: weekLabel(plan.weeks[i]), load: Math.round(c.loadMinutes), status: c.status })) ?? [];

  return (
    <div className="grid gap-4">
      <PlanOptionsBar value={options} onChange={setOptions} />

      <KpiRow columns={4}>
        <Kpi label="Work stations" value={data.workStations.length} note={`${options.horizon} weeks`} />
        <Kpi label="Average utilisation" value={totalCap > 0 ? formatPercent(totalLoad / totalCap) : "–"} note="All stations and weeks" tone="brand" />
        <Kpi label="Overloaded station-weeks" value={overloads} note="Load above 100%" tone={overloads ? "warning" : "success"} />
        <Kpi label="Peak" value={cells.length ? formatPercent(Math.max(...cells.map((c) => c.utilisation))) : "–"} note="Highest single week" />
      </KpiRow>

      {unrouted.length > 0 ? (
        <FormMessage tone="warning">
<span>
              {unrouted.map((r) => r.item.code).join(", ")} {unrouted.length === 1 ? "has" : "have"} planned orders but no routing, so no work-station time is counted for{" "}
              {unrouted.length === 1 ? "it" : "them"}. That is correct for purchased parts. If you make{" "}
              {unrouted.length === 1 ? "it" : "them"} in-house, add routing steps on{" "}
              <Link href="/app/work-stations" className="font-medium underline underline-offset-2">Work Stations</Link>.
            </span>
</FormMessage>
      ) : null}

      <SectionCard title="Load by station and week" description={`Utilisation = load ÷ capacity. Green below ${formatPercent(UTILISATION_WARNING, 0)}, amber up to 100%, red above. Click a cell for details.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-separate border-spacing-1 p-2 text-[12.5px]">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="sticky left-0 z-10 bg-card px-2 py-1 text-left font-medium">Station</th>
                {plan.weeks.map((w, i) => (
                  <th key={w} className="px-1 py-1 text-center font-mono font-medium tabular">
                    {weekLabel(w).split(" ")[0]}
                    <span className="sr-only"> week {i + 1}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {plan.capacity.map((row) => (
                <tr key={row.station.id}>
                  <td className="sticky left-0 z-10 bg-card px-2 py-1 font-sans font-medium whitespace-nowrap">{row.station.name}</td>
                  {row.weeks.map((c) => {
                    const active = row.station.id === selected?.station.id && c.week === week;
                    return (
                      <td key={c.week} className="p-0">
                        <button
                          type="button"
                          onClick={() => {
                            setStationId(row.station.id);
                            setWeek(c.week);
                          }}
                          className={cn(
                            "w-full min-w-14 rounded px-1.5 py-1.5 text-center transition-shadow",
                            cellTone(c.status, c.loadMinutes),
                            active && "ring-2 ring-foreground",
                          )}
                          aria-label={`${row.station.name}, ${weekLabel(plan.weeks[c.week - 1])}: ${formatPercent(c.utilisation)}`}
                        >
                          {c.loadMinutes === 0 ? "–" : formatPercent(c.utilisation, 0)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {selected && selectedCell ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <SectionCard title={`${selected.station.name} · load per week`} description={`Capacity ${formatNumber(selectedCell.capacityMinutes)} min per week (dashed line)`} bodyClassName="px-2 pt-4 pb-2">
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={20} />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => formatNumber(Number(v))} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }} formatter={(v) => [`${formatNumber(Number(v))} min`, "Load"]} />
                  <ReferenceLine y={selectedCell.capacityMinutes} stroke="var(--foreground)" strokeDasharray="5 4" />
                  <Bar dataKey="load" radius={[3, 3, 0, 0]} maxBarSize={32} isAnimationActive={false}>
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={d.status === "over" ? "var(--destructive)" : d.status === "warning" ? "var(--warning)" : "var(--chart-2)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title={`${selected.station.name} · ${weekLabel(plan.weeks[week - 1])}`}
            description={`${formatNumber(selectedCell.loadMinutes, 1)} of ${formatNumber(selectedCell.capacityMinutes)} min (${formatPercent(selectedCell.utilisation)})`}
          >
            {selectedCell.orders.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">No work planned at this station in this week.</p>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="px-4 py-2 font-medium">Order</th>
                    <th className="px-3 py-2 text-right font-medium">Qty</th>
                    <th className="px-3 py-2 text-right font-medium">To start</th>
                    <th className="px-4 py-2 text-right font-medium">Minutes</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {selectedCell.orders.map((o, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-2">{byId.get(o.productId)?.code}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(o.quantity)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(o.unitsToStart)}</td>
                      <td className="px-4 py-2 text-right">{formatNumber(o.minutes, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
              {selected.station.stations_available} × {availableMinutesPerDay(selected.station)} min × {selected.station.working_days_per_week} days ={" "}
              {formatNumber(selectedCell.capacityMinutes)} min ({formatMinutes(selectedCell.capacityMinutes)}) per week.
            </p>
          </SectionCard>
        </div>
      ) : null}

      <HowCalculated>
        <Formula label="Load" formula="Load_t = Σ planned orders released in week t [ setup time + units to start × cycle time ]" />
        <Formula label="Units to start (planned scrap)" formula="Units to start = ⌈planned quantity ÷ (1 − expected scrap rate)⌉" />
        <Formula label="Capacity" formula="Capacity = stations × (shift − breaks − maintenance) × working days" />
        <Formula label="Utilisation" formula="Utilisation_t = Load_t ÷ Capacity" />
        <p className="text-muted-foreground">
          Orders come from the MRP plan for every level. One setup is counted per order at each routing step, and all steps
          are loaded in the order&apos;s release week.
        </p>
      </HowCalculated>
    </div>
  );
}
