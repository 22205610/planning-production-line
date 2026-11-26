"use client";

import { useMemo, useState } from "react";
import { SectionCard } from "@/components/data/section-card";
import { InsightList } from "@/components/insights/insight-list";
import { ControlBar, ControlSelect, Kpi, KpiRow } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { weekLabel } from "@/lib/dates";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { buildAdvice } from "@/lib/planning/advisor";
import { FORECAST_METHOD_NAMES } from "@/lib/planning/forecasting";
import { ANOMALY_THRESHOLD } from "@/lib/planning/insights";
import { buildPlan, type PlanningData } from "@/lib/planning/model";
import { cn } from "@/lib/utils";

const SERVICE_LEVELS = [0.9, 0.95, 0.975, 0.99];

export function InsightsView({ data }: { data: PlanningData }) {
  const [serviceLevel, setServiceLevel] = useState(() =>
    SERVICE_LEVELS.includes(data.settings.default_service_level) ? data.settings.default_service_level : 0.95,
  );
  const plan = useMemo(() => buildPlan(data, { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 }), [data]);
  const advice = useMemo(() => buildAdvice(data, plan, serviceLevel), [data, plan, serviceLevel]);
  const currency = data.settings.currency;
  const byId = new Map(data.products.map((p) => [p.id, p]));

  const counts = { critical: 0, warning: 0, saving: 0, info: 0 };
  for (const i of advice.insights) counts[i.severity]++;
  const savings = advice.insights.filter((i) => i.severity === "saving").reduce((s, i) => s + i.value, 0);

  return (
    <div className="grid gap-4">
      <ControlBar>
        <ControlSelect
          id="ins-service"
          label="Target service level"
          value={String(serviceLevel)}
          onChange={(v) => setServiceLevel(Number(v))}
          options={SERVICE_LEVELS.map((s) => ({ value: String(s), label: `${formatPercent(s)} of cycles without stockout` }))}
          className="w-full sm:w-72"
        />
        <p className="pb-2 text-xs text-muted-foreground">Plan: cheapest method per product, lot-for-lot for components, next 12 weeks.</p>
      </ControlBar>

      <KpiRow columns={4}>
        <Kpi label="Act now" value={counts.critical} note="overloads, past-due, high risk" tone={counts.critical ? "warning" : "success"} />
        <Kpi label="To check" value={counts.warning} note="data, safety stock, capacity" />
        <Kpi label="Savings found" value={formatMoney(savings, currency, 0)} note={`${counts.saving} opportunities`} tone="success" />
        <Kpi label="Products analysed" value={plan.forecasts.size} note={`${plan.mrp.length} items in the plan`} />
      </KpiRow>

      <SectionCard title="Smart Insights" description="Ranked advice built from the calculations below. Each item opens the page with the details.">
        <InsightList insights={advice.insights} />
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Auto-Forecast" description="The most accurate method for each product, measured on held-out weeks.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Chosen model</th>
                  <th className="px-3 py-2 text-right font-medium">MAPE</th>
                  <th className="px-4 py-2 text-right font-medium">σ of errors</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular">
                {[...plan.forecasts.values()].map((f) => (
                  <tr key={f.productId} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2">{byId.get(f.productId)?.code}</td>
                    <td className="px-3 py-2 font-sans">{f.result ? FORECAST_METHOD_NAMES[f.result.method] : <span className="text-muted-foreground">{f.error}</span>}</td>
                    <td className="px-3 py-2 text-right">{f.result?.backtest.accuracy.mape == null ? "–" : `${formatNumber(f.result.backtest.accuracy.mape, 1)}%`}</td>
                    <td className="px-4 py-2 text-right">{f.result?.backtest.accuracy.errorStdDev == null ? "–" : formatNumber(f.result.backtest.accuracy.errorStdDev, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Data checks" description={`Demand values with a modified z-score above ${ANOMALY_THRESHOLD}.`}>
          {advice.anomalies.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">No unusual demand values found.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Week</th>
                  <th className="px-3 py-2 text-right font-medium">Value</th>
                  <th className="px-3 py-2 text-right font-medium">Typical</th>
                  <th className="px-4 py-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular">
                {advice.anomalies.map((a) => (
                  <tr key={`${a.product.id}-${a.week}`} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2">{a.product.code}</td>
                    <td className="px-3 py-2">{weekLabel(a.week)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-warning">{formatNumber(a.value)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(a.median)}</td>
                    <td className="px-4 py-2 text-right">{formatNumber(a.score, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Safety stock optimizer" description={`Safety stock for a ${formatPercent(serviceLevel)} service level from the spread of forecast errors.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-3 py-2 text-right font-medium">σ of errors</th>
                <th className="px-3 py-2 text-right font-medium">z</th>
                <th className="px-3 py-2 text-right font-medium">L (weeks)</th>
                <th className="px-3 py-2 text-right font-medium">Current</th>
                <th className="px-3 py-2 text-right font-medium">Recommended</th>
                <th className="px-4 py-2 text-right font-medium">Holding change / year</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {advice.safetyStock.map((row) => (
                <tr key={row.product.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-2">{row.product.code}</td>
                  <td className="px-3 py-2 text-right">{formatNumber(row.errorStdDev, 1)}</td>
                  <td className="px-3 py-2 text-right">{row.z.toFixed(3)}</td>
                  <td className="px-3 py-2 text-right">{row.leadTimeUsed}</td>
                  <td className="px-3 py-2 text-right">{formatNumber(row.current)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatNumber(row.recommended)}</td>
                  <td className={cn("px-4 py-2 text-right", row.annualHoldingChange > 0 ? "text-warning" : row.annualHoldingChange < 0 ? "text-success" : "")}>
                    {row.annualHoldingChange > 0 ? "+" : ""}
                    {formatMoney(row.annualHoldingChange, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Stockout risk" description="1,000 simulated demand scenarios per product against the planned receipts. Darker cells = higher chance of running out that week.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-separate border-spacing-1 p-2 text-[12.5px]">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="px-2 text-left font-medium">Product</th>
                <th className="px-2 text-left font-medium">Plan</th>
                <th className="px-2 text-right font-medium">Fill rate</th>
                {plan.weeks.map((w) => (
                  <th key={w} className="px-1 text-center font-mono font-medium">{weekLabel(w).split(" ")[0]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono tabular">
              {advice.risks.map((r) => (
                <tr key={r.product.id}>
                  <td className="px-2 font-medium">{r.product.code}</td>
                  <td className="px-2 font-sans">{r.method}</td>
                  <td className="px-2 text-right">{formatPercent(r.risk.fillRate)}</td>
                  {r.risk.stockoutProbability.map((p, i) => (
                    <td
                      key={i}
                      className="min-w-12 rounded px-1 py-1 text-center"
                      style={{ backgroundColor: p > 0 ? `color-mix(in srgb, var(--destructive) ${Math.min(80, 10 + p * 140)}%, transparent)` : undefined }}
                      title={`${weekLabel(plan.weeks[i])}: ${formatPercent(p)}`}
                    >
                      <span className={cn(p >= 0.25 && "font-semibold text-white", p === 0 && "text-muted-foreground/50")}>{p === 0 ? "0" : formatPercent(p, 0)}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Capacity levelling" description="Weeks above a product's weekly capacity, with the excess moved to the nearest earlier weeks that have room.">
        {advice.levelling.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Every planned week fits the products&apos; weekly capacity.</p>
        ) : (
          <div className="grid gap-4 p-4">
            {advice.levelling.map((l) => (
              <div key={l.product.id} className="grid gap-2">
                <p className="text-sm font-medium">
                  {l.product.code} · capacity {formatNumber(l.capacity)} per week
                  {l.levelling.unresolved.length ? <Badge className="ml-2 bg-destructive/10 text-destructive">Cannot be fully levelled</Badge> : <Badge className="ml-2 bg-success-soft text-success">Levelled for {formatMoney(l.levelling.extraHoldingCost, currency)}</Badge>}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max text-[12.5px]">
                    <tbody className="font-mono tabular">
                      <tr>
                        <td className="pr-3 font-sans text-muted-foreground">Planned releases</td>
                        {l.original.map((v, i) => (
                          <td key={i} className={cn("px-2 py-1 text-right", v > l.capacity && "rounded bg-destructive/10 text-destructive")}>{v || "·"}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="pr-3 font-sans text-muted-foreground">Levelled</td>
                        {l.levelling.releases.map((v, i) => (
                          <td key={i} className={cn("px-2 py-1 text-right font-semibold", v !== l.original[i] && "rounded bg-success-soft text-success")}>{v || "·"}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <HowCalculated>
        <Formula label="Auto-Forecast" formula="Each method is fitted on older weeks and tested on the newest weeks; the lowest mean absolute deviation (MAD) wins." />
        <Formula label="Data check (Iglewicz & Hoaglin modified z-score)" formula={`M_i = 0.6745 × (x_i − median) ÷ MAD;  |M_i| > ${ANOMALY_THRESHOLD} → check the value`} />
        <Formula label="Safety stock" formula="SS = z × σ_e × √L,  z = Φ⁻¹(service level),  σ_e = standard deviation of weekly forecast errors" />
        <Formula label="Stockout risk (Monte Carlo)" formula="1,000 runs: weekly demand ~ Normal(forecast, σ_e); risk_t = share of runs short in week t; fill rate = served ÷ demanded" />
        <Formula label="Capacity levelling" formula="Excess above capacity moves to the nearest earlier week with room; extra holding = Σ units × weeks earlier × h" />
        <p className="text-muted-foreground">
          These features run inside the app with no external AI service. Results are deterministic: the simulation uses a fixed
          random seed, so the same data always gives the same advice.
        </p>
      </HowCalculated>
    </div>
  );
}
