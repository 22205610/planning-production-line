/*
 * Demand forecasting (PLAN.md 4.2 and 4.10.1). Pure functions.
 *
 * Methods (D_t = demand in week t, F_t = forecast for week t):
 *   WMA   F_{t+1} = Σ w_i · D_{t−N+i}  (weights sum to 1, newest weight last)
 *         + trend T = (D_t − D_{t−N+1}) ÷ (N − 1), the average week-to-week change in the window
 *         k weeks ahead: WMA_t + k · T
 *   SES   L_t = αD_t + (1−α)L_{t−1};                      F_{t+k} = L_t
 *   HOLT  L_t = αD_t + (1−α)(L_{t−1}+T_{t−1})
 *         T_t = β(L_t − L_{t−1}) + (1−β)T_{t−1};          F_{t+k} = L_t + k·T_t
 *   HW    additive Holt-Winters with season length m:
 *         L_t = α(D_t − S_{t−m}) + (1−α)(L_{t−1}+T_{t−1})
 *         T_t = β(L_t − L_{t−1}) + (1−β)T_{t−1}
 *         S_t = γ(D_t − L_t) + (1−γ)S_{t−m};              F_{t+k} = L_t + k·T_t + S_{t−m+k}
 *
 * Smoothing constants are fitted by grid search (0.05 … 0.95, step 0.05) minimising the
 * squared one-week-ahead error on the training weeks. Accuracy is measured on held-out
 * weeks (the newest part of the history) that the fit never saw. Demand cannot be
 * negative, so forecasts are floored at 0.
 */

export type ForecastMethod = "WMA" | "SES" | "HOLT" | "HOLT_WINTERS";

export const FORECAST_METHOD_NAMES: Record<ForecastMethod, string> = {
  WMA: "Weighted moving average + trend",
  SES: "Simple exponential smoothing",
  HOLT: "Holt (level + trend)",
  HOLT_WINTERS: "Holt-Winters (level + trend + season)",
};

export type ForecastParams = {
  weights?: number[];
  useTrend?: boolean;
  alpha?: number;
  beta?: number;
  gamma?: number;
  seasonLength?: number;
};

export class ForecastInputError extends Error {}

const GRID = Array.from({ length: 19 }, (_, i) => Math.round((i + 1) * 5) / 100); // 0.05 … 0.95

export const DEFAULT_WMA_WEIGHTS = [0.2, 0.3, 0.5];

function checkSeries(data: number[]) {
  data.forEach((v, i) => {
    if (!Number.isFinite(v) || v < 0) throw new ForecastInputError(`Demand in week ${i + 1} must be 0 or more.`);
  });
}

function checkWeights(weights: number[]) {
  if (weights.length < 2 || weights.length > 12) throw new ForecastInputError("Use between 2 and 12 weights.");
  if (weights.some((w) => !(w > 0))) throw new ForecastInputError("Every weight must be greater than 0.");
  const sum = weights.reduce((s, w) => s + w, 0);
  if (Math.abs(sum - 1) > 1e-9) throw new ForecastInputError(`Weights must add up to 1 (they add up to ${sum.toFixed(4)}).`);
}

/** Minimum weeks of history each method needs before it can forecast. */
export function minimumHistory(method: ForecastMethod, params: ForecastParams = {}): number {
  switch (method) {
    case "WMA":
      return (params.weights ?? DEFAULT_WMA_WEIGHTS).length;
    case "SES":
      return 2;
    case "HOLT":
      return 3;
    case "HOLT_WINTERS":
      return 2 * (params.seasonLength ?? 13) + 1;
  }
}

type State = { forecastNext: (k: number) => number };

/**
 * Runs the model through the series. Returns the one-week-ahead forecast made for every week
 * (null where the model does not have enough history yet) and a function for k weeks ahead
 * from the end of the series.
 */
export function runModel(
  method: ForecastMethod,
  data: number[],
  params: ForecastParams,
): { oneStep: (number | null)[]; state: State } {
  checkSeries(data);
  const n = data.length;
  const oneStep: (number | null)[] = data.map(() => null);
  const floor = (x: number) => Math.max(0, x);

  if (method === "WMA") {
    const w = params.weights ?? DEFAULT_WMA_WEIGHTS;
    checkWeights(w);
    const N = w.length;
    const useTrend = params.useTrend ?? true;
    const at = (end: number) => {
      // forecast made after observing weeks end−N+1 … end (0-based end index)
      let level = 0;
      for (let i = 0; i < N; i++) level += w[i] * data[end - N + 1 + i];
      const trend = useTrend ? (data[end] - data[end - N + 1]) / (N - 1) : 0;
      return { level, trend };
    };
    for (let t = N; t < n; t++) {
      const { level, trend } = at(t - 1);
      oneStep[t] = floor(level + trend);
    }
    if (n < N) throw new ForecastInputError(`The weighted moving average needs at least ${N} weeks of history.`);
    const last = at(n - 1);
    return { oneStep, state: { forecastNext: (k) => floor(last.level + k * last.trend) } };
  }

  if (method === "SES") {
    const alpha = params.alpha ?? 0.3;
    if (n < 2) throw new ForecastInputError("Exponential smoothing needs at least 2 weeks of history.");
    let level = data[0];
    for (let t = 1; t < n; t++) {
      oneStep[t] = floor(level);
      level = alpha * data[t] + (1 - alpha) * level;
    }
    return { oneStep, state: { forecastNext: () => floor(level) } };
  }

  if (method === "HOLT") {
    const alpha = params.alpha ?? 0.3;
    const beta = params.beta ?? 0.1;
    if (n < 3) throw new ForecastInputError("Holt's method needs at least 3 weeks of history.");
    let level = data[1];
    let trend = data[1] - data[0];
    for (let t = 2; t < n; t++) {
      oneStep[t] = floor(level + trend);
      const prevLevel = level;
      level = alpha * data[t] + (1 - alpha) * (level + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
    }
    return { oneStep, state: { forecastNext: (k) => floor(level + k * trend) } };
  }

  // Holt-Winters, additive seasonality
  const m = params.seasonLength ?? 13;
  const alpha = params.alpha ?? 0.3;
  const beta = params.beta ?? 0.1;
  const gamma = params.gamma ?? 0.1;
  if (!Number.isInteger(m) || m < 2 || m > 52) throw new ForecastInputError("Season length must be 2 to 52 weeks.");
  if (n < 2 * m + 1) throw new ForecastInputError(`Holt-Winters needs at least ${2 * m + 1} weeks (two full seasons plus one).`);
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const first = data.slice(0, m);
  let level = mean(first);
  let trend = (mean(data.slice(m, 2 * m)) - level) / m;
  const season = first.map((x) => x - level); // season[t mod m]
  for (let t = m; t < n; t++) {
    const s = season[t % m];
    oneStep[t] = floor(level + trend + s);
    const prevLevel = level;
    level = alpha * (data[t] - s) + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    season[t % m] = gamma * (data[t] - level) + (1 - gamma) * s;
  }
  return {
    oneStep,
    state: { forecastNext: (k) => floor(level + k * trend + season[(n - 1 + k) % m]) },
  };
}

export type Accuracy = {
  /** Mean absolute deviation */
  mad: number;
  /** Mean absolute percentage error in %, over weeks with actual demand > 0 */
  mape: number | null;
  /** Weeks left out of MAPE because actual demand was 0 */
  mapeExcluded: number;
  rmse: number;
  /** Mean of (actual − forecast); positive = forecasts were too low */
  bias: number;
  /** Sample standard deviation of the errors (n − 1) */
  errorStdDev: number | null;
  count: number;
};

export function accuracy(actual: number[], forecast: number[]): Accuracy {
  if (actual.length !== forecast.length || actual.length === 0) {
    throw new ForecastInputError("Accuracy needs the same number of actual and forecast values.");
  }
  const errors = actual.map((a, i) => a - forecast[i]);
  const n = errors.length;
  const mad = errors.reduce((s, e) => s + Math.abs(e), 0) / n;
  const pct = actual.flatMap((a, i) => (a > 0 ? [Math.abs(errors[i]) / a] : []));
  const bias = errors.reduce((s, e) => s + e, 0) / n;
  const rmse = Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / n);
  const errorStdDev =
    n > 1 ? Math.sqrt(errors.reduce((s, e) => s + (e - bias) * (e - bias), 0) / (n - 1)) : null;
  return {
    mad,
    mape: pct.length ? (pct.reduce((s, x) => s + x, 0) / pct.length) * 100 : null,
    mapeExcluded: n - pct.length,
    rmse,
    bias,
    errorStdDev,
    count: n,
  };
}

function sse(method: ForecastMethod, data: number[], params: ForecastParams): number {
  const { oneStep } = runModel(method, data, params);
  let total = 0;
  oneStep.forEach((f, t) => {
    if (f !== null) total += (data[t] - f) ** 2;
  });
  return total;
}

/** Fits smoothing constants on `data` by grid search. WMA keeps its given weights. */
export function fitParams(method: ForecastMethod, data: number[], base: ForecastParams = {}): ForecastParams {
  if (method === "WMA") return { weights: base.weights ?? DEFAULT_WMA_WEIGHTS, useTrend: base.useTrend ?? true };
  let best: { params: ForecastParams; error: number } | null = null;
  const consider = (params: ForecastParams) => {
    const error = sse(method, data, params);
    if (!best || error < best.error - 1e-9) best = { params, error };
  };
  if (method === "SES") for (const alpha of GRID) consider({ alpha });
  if (method === "HOLT") for (const alpha of GRID) for (const beta of GRID) consider({ alpha, beta });
  if (method === "HOLT_WINTERS") {
    for (const alpha of GRID)
      for (const beta of GRID) for (const gamma of GRID) consider({ alpha, beta, gamma, seasonLength: base.seasonLength });
  }
  return best!.params;
}

export type Backtest = {
  method: ForecastMethod;
  params: ForecastParams;
  trainWeeks: number;
  testWeeks: number;
  /** One-week-ahead forecasts for the test weeks */
  testForecasts: number[];
  accuracy: Accuracy;
};

/** Splits off the newest weeks as a test set, fits on the rest, and measures one-week-ahead accuracy. */
export function backtest(method: ForecastMethod, data: number[], holdoutShare: number, base: ForecastParams = {}): Backtest {
  const n = data.length;
  const testWeeks = Math.max(4, Math.round(n * holdoutShare));
  const trainWeeks = n - testWeeks;
  if (trainWeeks < minimumHistory(method, base) + 2) {
    throw new ForecastInputError(`Not enough history to test ${FORECAST_METHOD_NAMES[method]}.`);
  }
  const params = fitParams(method, data.slice(0, trainWeeks), base);
  // Run over the full series with the fitted constants: each test-week forecast only uses earlier weeks.
  const { oneStep } = runModel(method, data, params);
  const testForecasts = oneStep.slice(trainWeeks).map((f) => f ?? 0);
  return { method, params, trainWeeks, testWeeks, testForecasts, accuracy: accuracy(data.slice(trainWeeks), testForecasts) };
}

export type ForecastResult = {
  method: ForecastMethod;
  params: ForecastParams;
  /** Forecast for the next `horizon` weeks */
  values: number[];
  /** ± band: 1.96 × standard deviation of test errors (about 95% of weeks if errors are normal) */
  band: number | null;
  backtest: Backtest;
  /** One-week-ahead forecasts over the whole history (null where not available) */
  fitted: (number | null)[];
};

/** Fits on the full history, forecasts `horizon` weeks, and attaches test accuracy. */
export function forecast(
  method: ForecastMethod,
  data: number[],
  horizon: number,
  holdoutShare: number,
  base: ForecastParams = {},
): ForecastResult {
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 104) {
    throw new ForecastInputError("Forecast between 1 and 104 weeks ahead.");
  }
  if (data.length < 8) throw new ForecastInputError("Forecasting needs at least 8 weeks of demand history.");
  const test = backtest(method, data, holdoutShare, base);
  const params = fitParams(method, data, base);
  const { oneStep, state } = runModel(method, data, params);
  const values = Array.from({ length: horizon }, (_, i) => state.forecastNext(i + 1));
  const sd = test.accuracy.errorStdDev;
  return { method, params, values, band: sd === null ? null : 1.96 * sd, backtest: test, fitted: oneStep };
}

export type AutoSelection = {
  best: ForecastResult;
  candidates: { method: ForecastMethod; backtest: Backtest | null; error: string | null }[];
};

/**
 * Tries every method that has enough history, measures each on the same held-out weeks,
 * and picks the lowest mean absolute deviation (ties go to the simpler model).
 */
export function autoForecast(
  data: number[],
  horizon: number,
  holdoutShare: number,
  options: { seasonLength?: number; weights?: number[] } = {},
): AutoSelection {
  const order: ForecastMethod[] = ["WMA", "SES", "HOLT", "HOLT_WINTERS"]; // simplest first
  const base: ForecastParams = { seasonLength: options.seasonLength ?? 13, weights: options.weights };
  const candidates = order.map((method) => {
    try {
      return { method, backtest: backtest(method, data, holdoutShare, base), error: null };
    } catch (error) {
      if (error instanceof ForecastInputError) return { method, backtest: null, error: error.message };
      throw error;
    }
  });
  const usable = candidates.filter((c) => c.backtest);
  if (usable.length === 0) throw new ForecastInputError(candidates[0].error ?? "Not enough history to forecast.");
  const winner = usable.reduce((a, b) => (b.backtest!.accuracy.mad < a.backtest!.accuracy.mad - 1e-9 ? b : a));
  return { best: forecast(winner.method, data, horizon, holdoutShare, base), candidates };
}
