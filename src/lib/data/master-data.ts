import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_SETTINGS,
  type BomItem,
  type DemandPoint,
  type Product,
  type Routing,
  type Settings,
  type WorkStation,
} from "@/lib/types";

/*
 * Read functions for master data. Each one checks the signed-in user first;
 * Row Level Security then limits rows to that user. Numeric columns come back
 * from PostgREST as numbers or strings, so they are normalised with Number().
 */

function toNumber(v: unknown): number {
  return typeof v === "number" ? v : Number(v);
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`Could not load ${what}: ${error.message}`);
}

export const getProducts = cache(async (): Promise<Product[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select("*").order("code");
  if (error) fail("products", error);
  return (data ?? []).map((p) => ({
    ...p,
    unit_cost: toNumber(p.unit_cost),
    setup_cost: toNumber(p.setup_cost),
    holding_cost_year: toNumber(p.holding_cost_year),
    expected_scrap_rate: toNumber(p.expected_scrap_rate),
  })) as Product[];
});

export const getBomItems = cache(async (): Promise<BomItem[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("bom_items").select("id, parent_id, component_id, qty_per_unit");
  if (error) fail("the bill of materials", error);
  return (data ?? []).map((b) => ({ ...b, qty_per_unit: toNumber(b.qty_per_unit) })) as BomItem[];
});

export const getWorkStations = cache(async (): Promise<WorkStation[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_stations")
    .select("id, name, stations_available, shift_min, breaks_min, maintenance_min, working_days_per_week")
    .order("name");
  if (error) fail("work stations", error);
  return (data ?? []) as WorkStation[];
});

export const getRoutings = cache(async (): Promise<Routing[]> => {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("routings")
    .select("id, product_id, work_station_id, sequence, setup_time_min, standard_cycle_time_min")
    .order("sequence");
  if (error) fail("routings", error);
  return (data ?? []).map((r) => ({
    ...r,
    setup_time_min: toNumber(r.setup_time_min),
    standard_cycle_time_min: toNumber(r.standard_cycle_time_min),
  })) as Routing[];
});

export const getDemandHistory = cache(async (): Promise<DemandPoint[]> => {
  await requireUser();
  const supabase = await createClient();
  const rows: DemandPoint[] = [];
  // PostgREST returns at most 1000 rows per request; page through larger histories.
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("demand_history")
      .select("id, product_id, period_start, quantity")
      .order("period_start")
      .range(from, from + pageSize - 1);
    if (error) fail("demand history", error);
    rows.push(...((data ?? []) as DemandPoint[]));
    if (!data || data.length < pageSize) break;
  }
  return rows;
});

export const getSettings = cache(async (): Promise<Settings> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) fail("settings", error);
  if (!data) return DEFAULT_SETTINGS;
  return {
    currency: data.currency,
    weeks_per_year: data.weeks_per_year,
    working_days_per_week: data.working_days_per_week,
    holding_cost_basis: data.holding_cost_basis,
    eoq_rounding: data.eoq_rounding,
    eoq_use_multiples: data.eoq_use_multiples,
    // Added by migration 20261127; default until it has been applied.
    eoq_cap_at_capacity: data.eoq_cap_at_capacity ?? DEFAULT_SETTINGS.eoq_cap_at_capacity,
    default_service_level: toNumber(data.default_service_level),
    forecast_holdout_share: toNumber(data.forecast_holdout_share),
  } as Settings;
});

export type WorkspaceCounts = {
  products: number;
  bomItems: number;
  workStations: number;
  demandWeeks: number;
  /** Products created by "Load sample factory" (their notes start with "Sample data"). */
  sampleProducts: number;
};

export const getWorkspaceCounts = cache(async (): Promise<WorkspaceCounts> => {
  await requireUser();
  const supabase = await createClient();
  const count = async (table: string) => {
    const { count: n, error } = await supabase.from(table).select("*", { count: "exact", head: true });
    if (error) fail(table, error);
    return n ?? 0;
  };
  const sampleCount = async () => {
    const { count: n, error } = await supabase
      .from("products")
      .select("*", { count: "exact", head: true })
      .like("notes", "Sample data%");
    if (error) fail("products", error);
    return n ?? 0;
  };
  const [products, bomItems, workStations, demandWeeks, sampleProducts] = await Promise.all([
    count("products"),
    count("bom_items"),
    count("work_stations"),
    count("demand_history"),
    sampleCount(),
  ]);
  return { products, bomItems, workStations, demandWeeks, sampleProducts };
});

/** Everything the planning pages need, loaded in parallel. */
export async function getPlanningData() {
  const [products, bom, demand, workStations, routings, settings] = await Promise.all([
    getProducts(),
    getBomItems(),
    getDemandHistory(),
    getWorkStations(),
    getRoutings(),
    getSettings(),
  ]);
  return { products, bom, demand, workStations, routings, settings };
}
