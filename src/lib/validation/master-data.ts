import { z } from "zod";
import { isMonday, mondayOf, parseIsoDate, toIsoDate } from "@/lib/dates";

/*
 * Input rules for master data. The same rules exist as CHECK constraints in the
 * database, so invalid data is stopped twice: here with a clear message, and in
 * Postgres as a final guard.
 */

type NumberRules = {
  label: string;
  min?: number;
  /** true = value must be strictly greater than min */
  exclusiveMin?: boolean;
  max?: number;
  exclusiveMax?: boolean;
  integer?: boolean;
  decimals?: number;
};

function describeMin(r: NumberRules) {
  return r.exclusiveMin ? `greater than ${r.min}` : `${r.min} or more`;
}

/** A number typed into a form field. Empty input is an error (not silently 0). */
export function numberField(r: NumberRules) {
  return z
    .string()
    .trim()
    .min(1, `Enter ${r.label}.`)
    .transform((v, ctx) => {
      const n = Number(v.replace(/,/g, ""));
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: "custom", message: `${capitalize(r.label)} must be a number.` });
        return z.NEVER;
      }
      if (r.integer && !Number.isInteger(n)) {
        ctx.addIssue({ code: "custom", message: `${capitalize(r.label)} must be a whole number.` });
        return z.NEVER;
      }
      if (r.min !== undefined && (r.exclusiveMin ? n <= r.min : n < r.min)) {
        ctx.addIssue({ code: "custom", message: `${capitalize(r.label)} must be ${describeMin(r)}.` });
        return z.NEVER;
      }
      if (r.max !== undefined && (r.exclusiveMax ? n >= r.max : n > r.max)) {
        ctx.addIssue({
          code: "custom",
          message: `${capitalize(r.label)} must be ${r.exclusiveMax ? "less than" : "at most"} ${r.max}.`,
        });
        return z.NEVER;
      }
      if (r.decimals !== undefined && decimalPlaces(v) > r.decimals) {
        ctx.addIssue({
          code: "custom",
          message: `${capitalize(r.label)} can have at most ${r.decimals} decimal places.`,
        });
        return z.NEVER;
      }
      return n;
    });
}

/** Optional number: empty input → null. */
export function optionalNumberField(r: NumberRules) {
  return z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.union([z.null(), numberField(r)]));
}

function decimalPlaces(v: string): number {
  const s = v.replace(/,/g, "");
  const i = s.indexOf(".");
  return i === -1 ? 0 : s.length - i - 1;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const uuid = (label: string) => z.uuid(`Choose ${label}.`);

/** Percent typed by the user (e.g. "5" for 5%) stored as a fraction (0.05). */
function percentAsFraction(r: Omit<NumberRules, "integer">) {
  return numberField({ ...r, decimals: r.decimals ?? 2 }).transform((p) => Math.round(p * 100) / 10000);
}

// ---------------------------------------------------------------------------

export const productSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Enter a product code.")
    .max(40, "Codes can be at most 40 characters.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/, "Use letters, numbers, spaces and . _ / - only."),
  name: z.string().trim().min(1, "Enter a product name.").max(120, "Names can be at most 120 characters."),
  type: z.enum(["finished", "component", "raw"], { message: "Choose a product type." }),
  unit: z.string().trim().min(1, "Enter a unit, for example pcs.").max(12, "Units can be at most 12 characters."),
  unit_cost: numberField({ label: "the unit cost", min: 0, max: 1e9, decimals: 4 }),
  setup_cost: numberField({ label: "the setup cost", min: 0, max: 1e9, decimals: 4 }),
  holding_cost_year: numberField({ label: "the holding cost", min: 0, max: 1e9, decimals: 4 }),
  lead_time_weeks: numberField({ label: "the lead time", min: 0, max: 104, integer: true }),
  safety_stock: numberField({ label: "the safety stock", min: 0, max: 1e9, integer: true }),
  opening_stock: numberField({ label: "the opening stock", min: 0, max: 1e9, integer: true }),
  weekly_capacity: optionalNumberField({ label: "the weekly capacity", min: 0, exclusiveMin: true, max: 1e9, integer: true }),
  expected_scrap_rate: percentAsFraction({ label: "the scrap rate", min: 0, max: 50, exclusiveMax: true }),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes can be at most 2000 characters.")
    .transform((v) => (v === "" ? null : v)),
});
export type ProductInput = z.output<typeof productSchema>;

export const bomItemSchema = z
  .object({
    parent_id: uuid("the parent product"),
    component_id: uuid("a component"),
    qty_per_unit: numberField({ label: "the quantity per unit", min: 0, exclusiveMin: true, max: 1e6, decimals: 4 }),
  })
  .refine((d) => d.parent_id !== d.component_id, {
    path: ["component_id"],
    message: "A product cannot be a component of itself.",
  });

export const workStationSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name.").max(80, "Names can be at most 80 characters."),
    stations_available: numberField({ label: "the number of stations", min: 1, max: 1000, integer: true }),
    shift_min: numberField({ label: "the shift time", min: 0, exclusiveMin: true, max: 1440, integer: true }),
    breaks_min: numberField({ label: "the break time", min: 0, max: 1440, integer: true }),
    maintenance_min: numberField({ label: "the maintenance time", min: 0, max: 1440, integer: true }),
    working_days_per_week: numberField({ label: "the working days", min: 1, max: 7, integer: true }),
  })
  .refine((d) => d.breaks_min + d.maintenance_min < d.shift_min, {
    path: ["breaks_min"],
    message: "Breaks plus maintenance must be shorter than the shift, or no time is left to produce.",
  });

export const routingSchema = z.object({
  product_id: uuid("a product"),
  work_station_id: uuid("a work station"),
  sequence: numberField({ label: "the step number", min: 1, max: 9999, integer: true }),
  setup_time_min: numberField({ label: "the setup time", min: 0, max: 100000, decimals: 2 }),
  standard_cycle_time_min: numberField({
    label: "the cycle time",
    min: 0,
    exclusiveMin: true,
    max: 100000,
    decimals: 4,
  }),
});

/** Any date is accepted and moved to the Monday of its week. */
export const weekStartField = z
  .string()
  .trim()
  .min(1, "Choose a week.")
  .transform((v, ctx) => {
    const d = parseIsoDate(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Enter a valid date (YYYY-MM-DD)." });
      return z.NEVER;
    }
    return isMonday(v) ? v : toIsoDate(mondayOf(d));
  });

export const demandPointSchema = z.object({
  product_id: uuid("a product"),
  period_start: weekStartField,
  quantity: numberField({ label: "the quantity", min: 0, max: 1e9, integer: true }),
});

export const settingsSchema = z.object({
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, for example USD, EUR or TRY."),
  weeks_per_year: numberField({ label: "weeks per year", min: 48, max: 53, integer: true }),
  working_days_per_week: numberField({ label: "working days per week", min: 1, max: 7, integer: true }),
  holding_cost_basis: z.enum(["ending", "average"]),
  eoq_rounding: z.enum(["up", "nearest"]),
  eoq_use_multiples: z.boolean(),
  eoq_cap_at_capacity: z.boolean(),
  default_service_level: percentAsFraction({ label: "the service level", min: 50, exclusiveMin: true, max: 100, exclusiveMax: true }),
  forecast_holdout_share: percentAsFraction({ label: "the test share", min: 10, max: 50, decimals: 1 }),
});

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name.").max(80, "Names can be at most 80 characters."),
  company: z
    .string()
    .trim()
    .max(100, "Company names can be at most 100 characters.")
    .transform((v) => (v === "" ? null : v)),
});

// ---------------------------------------------------------------------------
// Shop floor

const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" || v === "none" ? null : v))
  .pipe(z.union([z.null(), z.uuid("Choose a valid option.")]));

const optionalDate = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    if (!parseIsoDate(v)) {
      ctx.addIssue({ code: "custom", message: "Enter a valid date." });
      return z.NEVER;
    }
    return v;
  });

export const productionOrderSchema = z.object({
  order_no: z
    .string()
    .trim()
    .max(40, "Order numbers can be at most 40 characters.")
    .transform((v) => (v === "" ? null : v)),
  product_id: uuid("a product"),
  work_station_id: optionalUuid,
  units_required: numberField({ label: "the units required", min: 0, exclusiveMin: true, max: 1e9, integer: true }),
  expected_scrap_rate: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.union([z.null(), percentAsFraction({ label: "the scrap rate", min: 0, max: 50, exclusiveMax: true })])),
  start_date: optionalDate,
  queue_time_min: numberField({ label: "the queue time", min: 0, max: 1e6, integer: true }),
  status: z.enum(["planned", "released", "in_progress", "completed", "cancelled"]),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes can be at most 2000 characters.")
    .transform((v) => (v === "" ? null : v)),
});

/** "2026-11-26T08:30" typed in the browser's local time + the browser's UTC offset → ISO timestamp. */
export function localDateTimeToIso(value: string, timezoneOffsetMinutes: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) + timezoneOffsetMinutes * 60000;
  const date = new Date(utc);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const batchSchema = z
  .object({
    order_id: uuid("an order"),
    work_station_id: optionalUuid,
    started_at: z.string().min(1, "Enter when the batch started."),
    finished_at: z.string(),
    tz_offset: z.string(),
    setup_time_min: numberField({ label: "the setup time", min: 0, max: 100000, decimals: 2 }),
    units_started: numberField({ label: "units started", min: 0, max: 1e9, integer: true }),
    units_produced: numberField({ label: "units produced", min: 0, max: 1e9, integer: true }),
    defective: numberField({ label: "defective units", min: 0, max: 1e9, integer: true }),
    second_pass: numberField({ label: "second-pass units", min: 0, max: 1e9, integer: true }),
    scrapped: numberField({ label: "scrapped units", min: 0, max: 1e9, integer: true }),
    notes: z
      .string()
      .trim()
      .max(2000, "Notes can be at most 2000 characters.")
      .transform((v) => (v === "" ? null : v)),
  })
  .transform((d, ctx) => {
    const offset = Number(d.tz_offset) || 0;
    const started = localDateTimeToIso(d.started_at, offset);
    const finished = d.finished_at.trim() ? localDateTimeToIso(d.finished_at, offset) : null;
    if (!started) ctx.addIssue({ code: "custom", path: ["started_at"], message: "Enter a valid start date and time." });
    if (d.finished_at.trim() && !finished) ctx.addIssue({ code: "custom", path: ["finished_at"], message: "Enter a valid finish date and time." });
    if (started && finished && finished <= started) ctx.addIssue({ code: "custom", path: ["finished_at"], message: "The batch must finish after it started." });
    if (d.units_produced > d.units_started) ctx.addIssue({ code: "custom", path: ["units_produced"], message: "Units produced cannot exceed units started." });
    if (d.defective > d.units_produced) ctx.addIssue({ code: "custom", path: ["defective"], message: "Defective units cannot exceed units produced." });
    if (d.second_pass + d.scrapped > d.defective) {
      ctx.addIssue({ code: "custom", path: ["second_pass"], message: "Second-pass plus scrapped units cannot exceed the defective units." });
    }
    const { tz_offset: _ignored, ...rest } = d;
    void _ignored;
    return { ...rest, started_at: started ?? "", finished_at: finished };
  });

export const inventoryTransactionSchema = z
  .object({
    product_id: uuid("a product"),
    occurred_on: z
      .string()
      .trim()
      .refine((v) => parseIsoDate(v) !== null, "Enter a valid date."),
    type: z.enum(["receipt", "issue", "adjustment"], { message: "Choose a movement type." }),
    quantity: numberField({ label: "the quantity", min: -1e9, max: 1e9, integer: true }),
    reference: z
      .string()
      .trim()
      .max(80, "References can be at most 80 characters.")
      .transform((v) => (v === "" ? null : v)),
    note: z
      .string()
      .trim()
      .max(500, "Notes can be at most 500 characters.")
      .transform((v) => (v === "" ? null : v)),
  })
  .superRefine((d, ctx) => {
    if (d.type !== "adjustment" && d.quantity <= 0) {
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "Receipts and issues need a quantity greater than 0." });
    }
    if (d.type === "adjustment" && d.quantity === 0) {
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "An adjustment cannot be 0. Use a negative number to reduce stock." });
    }
  });

export const reservationSchema = z.object({
  product_id: uuid("a product"),
  order_id: optionalUuid,
  quantity: numberField({ label: "the quantity", min: 0, exclusiveMin: true, max: 1e9, integer: true }),
});
