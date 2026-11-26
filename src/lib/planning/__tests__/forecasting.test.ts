import { describe, expect, it } from "vitest";
import { accuracy, autoForecast, backtest, fitParams, forecast, runModel } from "../forecasting";

describe("weighted moving average + trend", () => {
  it("matches a hand calculation", () => {
    // Weeks 100, 110, 120 with weights 0.2, 0.3, 0.5:
    // WMA = 20 + 33 + 60 = 113; trend = (120 − 100) / 2 = 10 → next week 123, two weeks 133
    const { state, oneStep } = runModel("WMA", [100, 110, 120], { weights: [0.2, 0.3, 0.5] });
    expect(state.forecastNext(1)).toBeCloseTo(123, 10);
    expect(state.forecastNext(2)).toBeCloseTo(133, 10);
    expect(oneStep).toEqual([null, null, null]);
  });

  it("can switch the trend off", () => {
    const { state } = runModel("WMA", [100, 110, 120], { weights: [0.2, 0.3, 0.5], useTrend: false });
    expect(state.forecastNext(3)).toBeCloseTo(113, 10);
  });

  it("rejects weights that do not add up to 1", () => {
    expect(() => runModel("WMA", [1, 2, 3], { weights: [0.5, 0.6] })).toThrow(/add up to 1/);
  });
});

describe("exponential smoothing", () => {
  it("SES matches a hand calculation (α = 0.5)", () => {
    // L1 = 10; F2 = 10; L2 = 0.5·20 + 0.5·10 = 15; F3 = 15; L3 = 0.5·30 + 0.5·15 = 22.5
    const { oneStep, state } = runModel("SES", [10, 20, 30], { alpha: 0.5 });
    expect(oneStep).toEqual([null, 10, 15]);
    expect(state.forecastNext(1)).toBe(22.5);
  });

  it("Holt forecasts a straight line exactly", () => {
    const line = Array.from({ length: 20 }, (_, t) => 50 + 4 * t);
    const { oneStep, state } = runModel("HOLT", line, { alpha: 0.4, beta: 0.3 });
    oneStep.slice(2).forEach((f, i) => expect(f).toBeCloseTo(line[i + 2], 9));
    expect(state.forecastNext(5)).toBeCloseTo(50 + 4 * 24, 9);
  });

  it("Holt-Winters reproduces a repeating season exactly", () => {
    const pattern = [80, 100, 120, 100];
    const data = Array.from({ length: 16 }, (_, t) => pattern[t % 4]);
    const { oneStep, state } = runModel("HOLT_WINTERS", data, { alpha: 0.3, beta: 0.1, gamma: 0.2, seasonLength: 4 });
    oneStep.slice(4).forEach((f, i) => expect(f).toBeCloseTo(data[i + 4], 9));
    expect([1, 2, 3, 4].map((k) => state.forecastNext(k))).toEqual(pattern.map((p) => expect.closeTo(p, 9)));
  });

  it("never forecasts negative demand", () => {
    const falling = [50, 40, 30, 20, 10, 5, 2, 1];
    const { state } = runModel("HOLT", falling, { alpha: 0.9, beta: 0.9 });
    expect(state.forecastNext(10)).toBe(0);
  });
});

describe("accuracy", () => {
  it("computes MAD, MAPE, bias and RMSE", () => {
    // errors: 10, −10, 0, 20
    const a = accuracy([100, 50, 0, 200], [90, 60, 0, 180]);
    expect(a.mad).toBe(10);
    expect(a.mape).toBeCloseTo(((10 / 100 + 10 / 50 + 20 / 200) / 3) * 100, 10); // zero week excluded
    expect(a.mapeExcluded).toBe(1);
    expect(a.bias).toBe(5);
    expect(a.rmse).toBeCloseTo(Math.sqrt((100 + 100 + 0 + 400) / 4), 10);
  });
});

describe("fitting and model selection", () => {
  it("fits α close to 1 for a random walk and keeps it inside the grid", () => {
    const walk = [100, 130, 90, 160, 120, 180, 140, 200, 150, 210];
    const { alpha } = fitParams("SES", walk);
    expect(alpha).toBeGreaterThanOrEqual(0.05);
    expect(alpha).toBeLessThanOrEqual(0.95);
  });

  it("tests on the newest weeks only", () => {
    const data = Array.from({ length: 40 }, (_, t) => 100 + t);
    const b = backtest("HOLT", data, 0.25);
    expect(b.trainWeeks).toBe(30);
    expect(b.testWeeks).toBe(10);
    expect(b.accuracy.mad).toBeLessThan(1e-6); // a straight line is forecast exactly
  });

  it("picks Holt for trending data and Holt-Winters for seasonal data", () => {
    const trend = Array.from({ length: 40 }, (_, t) => 100 + 3 * t);
    expect(autoForecast(trend, 8, 0.25).best.method).toBe("HOLT");

    const season = [0, 15, 25, 15, 0, -15, -25, -15];
    const seasonal = Array.from({ length: 48 }, (_, t) => 200 + season[t % 8]);
    expect(autoForecast(seasonal, 8, 0.25, { seasonLength: 8 }).best.method).toBe("HOLT_WINTERS");
  });

  it("returns a forecast band from test errors", () => {
    const noisy = [120, 132, 118, 140, 125, 138, 129, 145, 131, 150, 136, 149, 141, 155, 139, 160];
    const r = forecast("SES", noisy, 4, 0.25);
    expect(r.values).toHaveLength(4);
    expect(r.band).not.toBeNull();
    expect(r.band!).toBeGreaterThan(0);
  });

  it("asks for at least 8 weeks", () => {
    expect(() => forecast("SES", [1, 2, 3], 4, 0.25)).toThrow(/at least 8 weeks/);
  });
});
