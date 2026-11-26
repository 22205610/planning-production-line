"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionCard } from "@/components/data/section-card";
import { FormMessage } from "@/components/forms/form-message";
import { Control, ControlBar, ControlSelect, HORIZON_OPTIONS, Kpi, KpiRow } from "@/components/planning/controls";
import { Formula, HowCalculated } from "@/components/planning/how-calculated";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { weekLabel } from "@/lib/dates";
import { formatDate, formatNumber } from "@/lib/format";
import { FORECAST_METHOD_NAMES, type ForecastMethod } from "@/lib/planning/forecasting";
import { detectAnomalies } from "@/lib/planning/insights";
import { planningWeeks, plannedProducts, productForecast, type PlanningData } from "@/lib/planning/model";
import { cn } from "@/lib/utils";

const METHOD_OPTIONS = [
  { value: "AUTO", label: "Automatic (most accurate)" },
  ...(Object.keys(FORECAST_METHOD_NAMES) as ForecastMethod[]).map((m) => ({ value: m, label: FORECAST_METHOD_NAMES[m] })),
];

function parseWeights(text: string): number[] | null {
  const parts = text.split(/[,;\s]+/).filter(Boolean).map(Number);
  if (parts.length < 2 || parts.some((p) => !(p > 0))) return null;
  const sum = parts.reduce((s, p) => s + p, 0);
  return Math.abs(sum - 1) < 1e-9 ? parts : null;
}

export function ForecastingView({ data }: { data: PlanningData }) {
  const products = useMemo(() => plannedProducts(data), [data]);
  const [productId, setProductId] = useState(() => products[0].id);
  const [method, setMethod] = useState<ForecastMethod | "AUTO">("AUTO");
  const [horizon, setHorizon] = useState(12);
  const [seasonLength, setSeasonLength] = useState(13);
  const [weightsText, setWeightsText] = useState("0.2, 0.3, 0.5");
  const [useTrend, setUseTrend] = useState(true);

  const weights = parseWeights(weightsText);
  const product = products.find((p) => p.id === productId)!;

  const pf = useMemo(
    () =>
      productForecast(
        data,
        productId,
        horizon,
        { method, params: { weights: weights ?? undefined, useTrend } },
        seasonLength,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, productId, method, horizon, seasonLength, weightsText, useTrend],
  );
  const anomalies = useMemo(() => detectAnomalies(pf.history.map((h) => h.quantity)), [pf.history]);
  const weeks = planningWeeks(data.firstWeek, horizon);

  const r = pf.result;
  const chartData = useMemo(() => {
    if (!r) return [];
    const history = pf.history.map((h, i) => ({
      label: weekLabel(h.period_start),
      week: h.period_start,
      actual: h.quantity,
      fitted: r.fitted[i] ?? undefined,
    }));
    const future = weeks.map((w, i) => {
      const value = r.values[pf.offset - 1 + i];
      return {
        label: weekLabel(w),
        week: w,
        forecast: value,
        band: r.band !== null ? [Math.max(0, value - r.band), value + r.band] : undefined,
      };
    });
    return [...history, ...future];
  }, [r, pf.history, pf.offset, weeks]);

  return (
    <div className="grid gap-4">
      <ControlBar>
        <ControlSelect
          id="fc-product"
          label="Product"
          value={productId}
          onChange={setProductId}
          options={products.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
          className="w-full sm:w-64"
        />
        <ControlSelect id="fc-method" label="Method" value={method} onChange={(v) => setMethod(v as ForecastMethod | "AUTO")} options={METHOD_OPTIONS} className="w-full sm:w-72" />
        <ControlSelect id="fc-horizon" label="Forecast" value={String(horizon)} onChange={(v) => setHorizon(Number(v))} options={HORIZON_OPTIONS} className="w-32" />
        {method === "AUTO" || method === "HOLT_WINTERS" ? (
          <ControlSelect
            id="fc-season"
            label="Season length"
            value={String(seasonLength)}
            onChange={(v) => setSeasonLength(Number(v))}
            options={[4, 8, 13, 26, 52].map((n) => ({ value: String(n), label: `${n} weeks` }))}
            className="w-32"
          />
        ) : null}
        {method === "AUTO" || method === "WMA" ? (
          <>
            <Control id="fc-weights" label="WMA weights (oldest → newest)" className="w-52">
              <Input
                id="fc-weights"
                value={weightsText}
                onChange={(e) => setWeightsText(e.target.value)}
                aria-invalid={weights === null || undefined}
                className="h-9 bg-card font-mono"
              />
            </Control>
            <label htmlFor="fc-trend" className="flex h-9 items-center gap-2 text-[13px]">
              <Switch id="fc-trend" checked={useTrend} onCheckedChange={setUseTrend} /> Trend adjustment
            </label>
          </>
        ) : null}
      </ControlBar>
      {weights === null && (method === "AUTO" || method === "WMA") ? (
        <FormMessage tone="error">Weights must be positive numbers that add up to 1, for example 0.2, 0.3, 0.5.</FormMessage>
      ) : null}

      {anomalies.length > 0 ? (
        <FormMessage tone="warning">
<span>
              {anomalies.length === 1 ? "One week looks" : `${anomalies.length} weeks look`} abnormal compared with the rest of the
              history:{" "}
              {anomalies
                .map((a) => `${weekLabel(pf.history[a.index].period_start)} (${formatNumber(a.value)}, typical ${formatNumber(a.median)})`)
                .join(", ")}
              . A data-entry error distorts every forecast. Check it on{" "}
              <Link href="/app/demand" className="font-medium underline underline-offset-2">
                Demand Data
              </Link>
              .
            </span>
</FormMessage>
      ) : null}

      {pf.error || !r ? (
        <FormMessage tone="error">{pf.error ?? "No forecast available."}</FormMessage>
      ) : (
        <>
          <KpiRow columns={5}>
            <Kpi label="Method" value={<span className="font-sans text-base">{FORECAST_METHOD_NAMES[r.method]}</span>} note={method === "AUTO" ? "Chosen automatically" : "Chosen by you"} />
            <Kpi label="MAD (test weeks)" value={formatNumber(r.backtest.accuracy.mad, 1)} note={`${product.unit} per week, ${r.backtest.testWeeks} weeks`} />
            <Kpi
              label="MAPE (test weeks)"
              value={r.backtest.accuracy.mape === null ? "–" : `${formatNumber(r.backtest.accuracy.mape, 1)}%`}
              note={r.backtest.accuracy.mapeExcluded ? `${r.backtest.accuracy.mapeExcluded} zero weeks excluded` : "Mean absolute % error"}
            />
            <Kpi
              label="Bias"
              value={`${r.backtest.accuracy.bias >= 0 ? "+" : ""}${formatNumber(r.backtest.accuracy.bias, 1)}`}
              note={Math.abs(r.backtest.accuracy.bias) < r.backtest.accuracy.mad / 3 ? "Balanced" : r.backtest.accuracy.bias > 0 ? "Forecasts too low" : "Forecasts too high"}
            />
            <Kpi label={`Next ${horizon} weeks`} value={formatNumber(pf.grossRequirements.reduce((s, v) => s + v, 0))} note={`${product.unit}, from ${formatDate(weeks[0])}`} tone="brand" />
          </KpiRow>

          <SectionCard
            title="History and forecast"
            description="Solid: actual demand. Dashed: what the model would have forecast one week earlier. Orange: forecast with its 95% band."
            bodyClassName="px-2 pt-4 pb-2"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={32} />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }}
                    formatter={(value, name) => {
                      if (Array.isArray(value)) return [`${formatNumber(Number(value[0]))} – ${formatNumber(Number(value[1]))}`, "95% band"];
                      const label = name === "actual" ? "Actual" : name === "fitted" ? "One-week-ahead" : "Forecast";
                      return [formatNumber(Number(value), 1), label];
                    }}
                  />
                  <ReferenceLine x={weekLabel(weeks[0])} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: "Plan starts", fill: "var(--muted-foreground)", fontSize: 11, position: "insideTopLeft" }} />
                  <Area dataKey="band" stroke="none" fill="var(--chart-1)" fillOpacity={0.12} isAnimationActive={false} />
                  <Line dataKey="actual" stroke="var(--chart-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line dataKey="fitted" stroke="var(--muted-foreground)" strokeWidth={1.25} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                  <Line dataKey="forecast" stroke="var(--chart-1)" strokeWidth={2.25} dot={{ r: 2.5, fill: "var(--chart-1)" }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-2">
            {pf.candidates ? (
              <SectionCard title="Method comparison" description={`Accuracy on the newest ${r.backtest.testWeeks} weeks, which the models did not see when fitting.`}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-[13px]">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr className="border-b border-border">
                        <th className="px-4 py-2 font-medium">Method</th>
                        <th className="px-4 py-2 text-right font-medium">MAD</th>
                        <th className="px-4 py-2 text-right font-medium">MAPE</th>
                        <th className="px-4 py-2 text-right font-medium">RMSE</th>
                        <th className="px-4 py-2 text-right font-medium">Bias</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular">
                      {pf.candidates.map((c) => (
                        <tr key={c.method} className={cn("border-b border-border/60 last:border-0", c.method === r.method && "bg-success-soft/60")}>
                          <td className="px-4 py-2 font-sans">
                            {FORECAST_METHOD_NAMES[c.method]}
                            {c.method === r.method ? <Badge className="ml-2 bg-success text-white">Best</Badge> : null}
                          </td>
                          {c.backtest ? (
                            <>
                              <td className="px-4 py-2 text-right">{formatNumber(c.backtest.accuracy.mad, 2)}</td>
                              <td className="px-4 py-2 text-right">{c.backtest.accuracy.mape === null ? "–" : `${formatNumber(c.backtest.accuracy.mape, 1)}%`}</td>
                              <td className="px-4 py-2 text-right">{formatNumber(c.backtest.accuracy.rmse, 2)}</td>
                              <td className="px-4 py-2 text-right">{formatNumber(c.backtest.accuracy.bias, 2)}</td>
                            </>
                          ) : (
                            <td colSpan={4} className="px-4 py-2 font-sans text-xs text-muted-foreground">
                              {c.error}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                  Lowest MAD wins; on a tie the simpler method is kept. MAD = mean |actual − forecast|; MAPE = mean |error| ÷ actual.
                </p>
              </SectionCard>
            ) : null}

            <SectionCard title="Forecast by week" description="Rounded to whole units, these become the gross requirements in the production schedule.">
              <div className="max-h-[340px] overflow-auto">
                <table className="w-full text-[13px]">
                  <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-4 py-2 font-medium">Week</th>
                      <th className="px-4 py-2 text-right font-medium">Forecast</th>
                      <th className="px-4 py-2 text-right font-medium">Planned (rounded)</th>
                      <th className="px-4 py-2 text-right font-medium">95% range</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular">
                    {weeks.map((w, i) => {
                      const v = r.values[pf.offset - 1 + i];
                      return (
                        <tr key={w} className="border-b border-border/60 last:border-0">
                          <td className="px-4 py-1.5">
                            {weekLabel(w)} <span className="font-sans text-xs text-muted-foreground">{formatDate(w)}</span>
                          </td>
                          <td className="px-4 py-1.5 text-right">{formatNumber(v, 1)}</td>
                          <td className="px-4 py-1.5 text-right font-semibold">{formatNumber(pf.grossRequirements[i])}</td>
                          <td className="px-4 py-1.5 text-right text-muted-foreground">
                            {r.band === null ? "–" : `${formatNumber(Math.max(0, v - r.band))} – ${formatNumber(v + r.band)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <HowCalculated>
            <ForecastExplanation method={r.method} params={r.params} offset={pf.offset} band={r.band} holdout={r.backtest.testWeeks} train={r.backtest.trainWeeks} />
          </HowCalculated>
        </>
      )}
    </div>
  );
}

function ForecastExplanation({
  method,
  params,
  offset,
  band,
  holdout,
  train,
}: {
  method: ForecastMethod;
  params: { weights?: number[]; useTrend?: boolean; alpha?: number; beta?: number; gamma?: number; seasonLength?: number };
  offset: number;
  band: number | null;
  holdout: number;
  train: number;
}) {
  return (
    <>
      {method === "WMA" ? (
        <>
          <Formula label="Weighted moving average" formula={`WMA_t = ${(params.weights ?? []).map((w, i, a) => `${w}·D_{t−${a.length - 1 - i}}`).join(" + ")}`} />
          {params.useTrend ? <Formula label="Trend adjustment (average week-to-week change in the window)" formula={`T = (D_t − D_{t−${(params.weights?.length ?? 3) - 1}}) ÷ ${(params.weights?.length ?? 3) - 1};  F_{t+k} = WMA_t + k·T`} /> : null}
        </>
      ) : null}
      {method === "SES" ? <Formula label="Simple exponential smoothing" formula={`L_t = ${params.alpha}·D_t + ${round(1 - (params.alpha ?? 0))}·L_{t−1};  F_{t+k} = L_t`} /> : null}
      {method === "HOLT" ? (
        <Formula
          label="Holt's linear trend"
          formula={`L_t = ${params.alpha}·D_t + ${round(1 - (params.alpha ?? 0))}·(L_{t−1} + T_{t−1});  T_t = ${params.beta}·(L_t − L_{t−1}) + ${round(1 - (params.beta ?? 0))}·T_{t−1};  F_{t+k} = L_t + k·T_t`}
        />
      ) : null}
      {method === "HOLT_WINTERS" ? (
        <Formula
          label={`Additive Holt-Winters, season ${params.seasonLength} weeks`}
          formula={`L_t = ${params.alpha}·(D_t − S_{t−m}) + ${round(1 - (params.alpha ?? 0))}·(L_{t−1} + T_{t−1});  T_t = ${params.beta}·ΔL + ${round(1 - (params.beta ?? 0))}·T_{t−1};  S_t = ${params.gamma}·(D_t − L_t) + ${round(1 - (params.gamma ?? 0))}·S_{t−m}`}
        />
      ) : null}
      <p className="text-muted-foreground">
        {method === "WMA"
          ? "Weights are yours; the forecast uses the newest weeks of history."
          : "Smoothing constants were chosen by trying every value from 0.05 to 0.95 (step 0.05) and keeping the one with the smallest squared one-week-ahead error."}{" "}
        Accuracy was measured on the newest {holdout} weeks after fitting on the first {train} weeks.
        {band !== null ? ` The 95% band is ±1.96 × the standard deviation of those test errors (±${formatNumber(band, 1)}).` : ""}
        {offset > 1 ? ` The history ends ${offset - 1} week${offset > 2 ? "s" : ""} before the plan starts, so the forecast is stepped forward that many weeks.` : ""}{" "}
        Forecasts below zero are set to zero.
      </p>
    </>
  );
}

function round(x: number) {
  return Math.round(x * 100) / 100;
}
