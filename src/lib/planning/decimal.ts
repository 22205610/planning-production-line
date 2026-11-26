import Decimal from "decimal.js";

/**
 * Exact decimal arithmetic for money and fractional quantities.
 * JavaScript numbers are binary floating point (0.1 + 0.2 = 0.30000000000000004);
 * Decimal keeps base-10 values exact, so cost totals and ⌈x⌉ roundings are correct.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

export function dec(value: number | string | Dec): Dec {
  return new D(value);
}

/** Converts a Decimal to a number rounded to `places` decimals (for results and display). */
export function toNumber(value: Dec, places = 6): number {
  return value.toDecimalPlaces(places).toNumber();
}

/** ⌈numerator ÷ denominator⌉ computed exactly, e.g. ⌈100 ÷ 0.9⌉ = 112 and ⌈90 ÷ 0.9⌉ = 100. */
export function ceilDiv(numerator: number | Dec, denominator: number | Dec): number {
  return dec(numerator).div(dec(denominator)).ceil().toNumber();
}
