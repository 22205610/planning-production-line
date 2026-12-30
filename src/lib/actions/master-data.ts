"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  type ActionState,
  dbErrorMessage,
  formText,
  ok,
  validationFailed,
} from "@/lib/actions/result";
import {
  bomItemSchema,
  demandPointSchema,
  productSchema,
  profileSchema,
  routingSchema,
  settingsSchema,
  workStationSchema,
} from "@/lib/validation/master-data";
import { isMonday } from "@/lib/dates";
import { buildSampleWorkspace, SAMPLE_WORK_STATIONS } from "@/lib/sample-data";

/*
 * Server Actions for master data. Every action:
 *  1. confirms the user is signed in (requireUser);
 *  2. validates the input with zod (same rules as the database CHECK constraints);
 *  3. writes through Supabase, where Row Level Security limits it to the user's rows;
 *  4. refreshes the page so the new data shows.
 */

const optionalId = z.union([z.literal(""), z.uuid()]).transform((v) => (v === "" ? null : v));

function entries(formData: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, formText(formData, k)]));
}

async function upsertRow(
  table: string,
  id: string | null,
  values: Record<string, unknown>,
  labels: { unique?: string; inUse?: string },
): Promise<string | null> {
  const supabase = await createClient();
  const query = id
    ? supabase.from(table).update(values).eq("id", id).select("id").single()
    : supabase.from(table).insert(values).select("id").single();
  const { error } = await query;
  return error ? dbErrorMessage(error, labels) : null;
}

async function deleteRow(table: string, id: string, labels: { inUse?: string } = {}): Promise<ActionState> {
  await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { status: "error", message: "That record could not be found." };
  const supabase = await createClient();
  const { error, count } = await supabase.from(table).delete({ count: "exact" }).eq("id", parsed.data);
  if (error) return { status: "error", message: dbErrorMessage(error, labels) };
  if (count === 0) return { status: "error", message: "That record no longer exists. Refresh the page." };
  refresh();
  return ok("Deleted.");
}

// ---------------------------------------------------------------------------
// Products

const PRODUCT_FIELDS = [
  "code",
  "name",
  "type",
  "unit",
  "unit_cost",
  "setup_cost",
  "holding_cost_year",
  "lead_time_weeks",
  "safety_stock",
  "opening_stock",
  "weekly_capacity",
  "expected_scrap_rate",
  "notes",
];

export async function saveProduct(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = productSchema.safeParse(entries(formData, PRODUCT_FIELDS));
  if (!id.success) return { status: "error", message: "That product could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const message = await upsertRow("products", id.data, parsed.data, {
    unique: `A product with code "${parsed.data.code}" already exists. Codes must be unique.`,
  });
  if (message) return { status: "error", message };
  refresh();
  return ok(id.data ? `Saved ${parsed.data.code}.` : `Added ${parsed.data.code}.`);
}

export async function deleteProduct(id: string): Promise<ActionState> {
  return deleteRow("products", id, {
    inUse: "This product has production orders. Delete or complete those orders first.",
  });
}

// ---------------------------------------------------------------------------
// Bill of materials

export async function saveBomItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = bomItemSchema.safeParse(entries(formData, ["parent_id", "component_id", "qty_per_unit"]));
  if (!id.success) return { status: "error", message: "That BOM line could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const message = await upsertRow("bom_items", id.data, parsed.data, {
    unique: "This component is already in the bill of materials. Edit its quantity instead.",
  });
  if (message) return { status: "error", message };
  refresh();
  return ok(id.data ? "Quantity updated." : "Component added.");
}

export async function deleteBomItem(id: string): Promise<ActionState> {
  return deleteRow("bom_items", id);
}

// ---------------------------------------------------------------------------
// Work stations and routings

export async function saveWorkStation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = workStationSchema.safeParse(
    entries(formData, ["name", "stations_available", "shift_min", "breaks_min", "maintenance_min", "working_days_per_week"]),
  );
  if (!id.success) return { status: "error", message: "That work station could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const message = await upsertRow("work_stations", id.data, parsed.data, {
    unique: `A work station called "${parsed.data.name}" already exists.`,
  });
  if (message) return { status: "error", message };
  refresh();
  return ok(id.data ? `Saved ${parsed.data.name}.` : `Added ${parsed.data.name}.`);
}

export async function deleteWorkStation(id: string): Promise<ActionState> {
  return deleteRow("work_stations", id, {
    inUse: "Production orders or batches use this work station. Reassign or delete them first.",
  });
}

export async function saveRouting(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = routingSchema.safeParse(
    entries(formData, ["product_id", "work_station_id", "sequence", "setup_time_min", "standard_cycle_time_min"]),
  );
  if (!id.success) return { status: "error", message: "That routing step could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const message = await upsertRow("routings", id.data, parsed.data, {
    unique: "This product already has a step at this work station. Edit that step instead.",
  });
  if (message) return { status: "error", message };
  refresh();
  return ok(id.data ? "Routing step saved." : "Routing step added.");
}

export async function deleteRouting(id: string): Promise<ActionState> {
  return deleteRow("routings", id);
}

// ---------------------------------------------------------------------------
// Demand history

export async function saveDemandPoint(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = optionalId.safeParse(formText(formData, "id"));
  const parsed = demandPointSchema.safeParse(entries(formData, ["product_id", "period_start", "quantity"]));
  if (!id.success) return { status: "error", message: "That demand entry could not be found." };
  if (!parsed.success) return validationFailed(parsed.error);

  const supabase = await createClient();
  const { error } = id.data
    ? await supabase.from("demand_history").update(parsed.data).eq("id", id.data).select("id").single()
    : await supabase
        .from("demand_history")
        .upsert(parsed.data, { onConflict: "product_id,period_start" })
        .select("id")
        .single();
  if (error) {
    return { status: "error", message: dbErrorMessage(error, { unique: "This week already has a demand value." }) };
  }
  refresh();
  return ok("Demand saved.");
}

export async function deleteDemandPoint(id: string): Promise<ActionState> {
  return deleteRow("demand_history", id);
}

const importRowsSchema = z
  .array(
    z.object({
      product_id: z.uuid(),
      period_start: z.string().refine(isMonday, "Week must start on a Monday."),
      quantity: z.number().int().min(0).max(1e9),
    }),
  )
  .min(1, "There are no rows to import.")
  .max(20000, "Import at most 20,000 rows at a time.");

/** Imports demand rows prepared and checked by the import dialog. Existing weeks are overwritten. */
export async function importDemand(rows: unknown): Promise<ActionState> {
  await requireUser();
  const parsed = importRowsSchema.safeParse(rows);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "The import data is not valid." };
  }
  const unique = new Set(parsed.data.map((r) => `${r.product_id}|${r.period_start}`));
  if (unique.size !== parsed.data.length) {
    return { status: "error", message: "The file has the same product and week more than once." };
  }

  const supabase = await createClient();
  const chunk = 1000;
  for (let i = 0; i < parsed.data.length; i += chunk) {
    const { error } = await supabase
      .from("demand_history")
      .upsert(parsed.data.slice(i, i + chunk), { onConflict: "product_id,period_start" });
    if (error) {
      refresh();
      return {
        status: "error",
        message: `${i > 0 ? `${i} rows were imported, then the import stopped: ` : ""}${dbErrorMessage(error)}`,
      };
    }
  }
  refresh();
  return ok(`Imported ${parsed.data.length} weeks of demand.`);
}

const missingCodesSchema = z
  .array(productSchema.shape.code)
  .min(1, "There are no products to create.")
  .max(500, "Create at most 500 products at a time.");

/**
 * Creates products that a demand file refers to but that do not exist yet.
 * Only the code is known, so the name is the code and every cost, lead time and
 * stock value starts at the database default of 0. The planner fills them in later.
 */
export async function createProductsFromCodes(
  codes: unknown,
): Promise<ActionState & { products?: { id: string; code: string }[] }> {
  await requireUser();
  const parsed = missingCodesSchema.safeParse(codes);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "The product codes are not valid." };
  }
  const unique = [...new Map(parsed.data.map((c) => [c.toUpperCase(), c])).values()];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert(unique.map((code) => ({ code, name: code, type: "finished" })))
    .select("id, code");
  if (error) {
    return {
      status: "error",
      message: dbErrorMessage(error, { unique: "One of these product codes already exists. Refresh the page and try again." }),
    };
  }
  refresh();
  return {
    ...ok(`Added ${unique.length} product${unique.length === 1 ? "" : "s"}. Their costs are 0 for now: set them on the Products page before planning.`),
    products: data ?? [],
  };
}

// ---------------------------------------------------------------------------
// Settings and profile

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse({
    ...entries(formData, [
      "currency",
      "weeks_per_year",
      "working_days_per_week",
      "holding_cost_basis",
      "eoq_rounding",
      "default_service_level",
      "forecast_holdout_share",
    ]),
    eoq_use_multiples: formData.get("eoq_use_multiples") === "on",
    eoq_cap_at_capacity: formData.get("eoq_cap_at_capacity") === "on",
  });
  if (!parsed.success) return validationFailed(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(parsed.data).eq("user_id", user.id).select("user_id").single();
  if (error) {
    if (error.message.includes("eoq_cap_at_capacity")) {
      return {
        status: "error",
        message: "The database needs a small update before this setting can be saved. Run the SQL file supabase/migrations/20261127000000_eoq_cap_and_account_deletion.sql in Supabase.",
      };
    }
    return { status: "error", message: dbErrorMessage(error) };
  }
  refresh();
  return ok("Planning settings saved.");
}

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(entries(formData, ["full_name", "company"]));
  if (!parsed.success) return validationFailed(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id).select("id").single();
  if (error) return { status: "error", message: dbErrorMessage(error) };
  refresh();
  return ok("Profile saved.");
}

// ---------------------------------------------------------------------------
// Sample data and reset

export async function loadSampleData(): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();

  const { count, error: countError } = await supabase.from("products").select("*", { count: "exact", head: true });
  if (countError) return { status: "error", message: dbErrorMessage(countError) };
  if ((count ?? 0) > 0) {
    return {
      status: "error",
      message: "Your workspace already has products. Sample data can only be loaded into an empty workspace.",
    };
  }

  const sample = buildSampleWorkspace(new Date());

  const { data: products, error: pErr } = await supabase.from("products").insert(sample.products).select("id, code");
  if (pErr || !products) return { status: "error", message: dbErrorMessage(pErr ?? { message: "" }) };
  const productId = new Map(products.map((p) => [p.code as string, p.id as string]));

  const { data: stations, error: sErr } = await supabase
    .from("work_stations")
    .insert(sample.workStations)
    .select("id, name");
  if (sErr || !stations) return { status: "error", message: dbErrorMessage(sErr ?? { message: "" }) };
  const stationId = new Map(stations.map((s) => [s.name as string, s.id as string]));

  const steps: { table: string; rows: Record<string, unknown>[] }[] = [
    {
      table: "bom_items",
      rows: sample.bom.map((b) => ({
        parent_id: productId.get(b.parent),
        component_id: productId.get(b.component),
        qty_per_unit: b.qty,
      })),
    },
    {
      table: "routings",
      rows: sample.routings.map((r) => ({
        product_id: productId.get(r.product),
        work_station_id: stationId.get(r.station),
        sequence: r.sequence,
        setup_time_min: r.setup,
        standard_cycle_time_min: r.cycle,
      })),
    },
    {
      table: "demand_history",
      rows: sample.demand.map((d) => ({
        product_id: productId.get(d.product),
        period_start: d.week,
        quantity: d.quantity,
      })),
    },
  ];
  for (const step of steps) {
    const { error } = await supabase.from(step.table).insert(step.rows);
    if (error) return { status: "error", message: dbErrorMessage(error) };
  }

  refresh();
  return ok("Sample factory loaded: 9 products, 3 work stations and 52 weeks of demand.");
}

/**
 * Removes only what "Load sample factory" created: products whose notes start with
 * "Sample data" (with their BOM lines, routings, demand, stock movements and orders) and the
 * sample work stations once nothing else uses them. The user's own data is kept.
 */
export async function removeSampleData(): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { data: sample, error } = await supabase.from("products").select("id").like("notes", "Sample data%");
  if (error) return { status: "error", message: dbErrorMessage(error) };
  const ids = (sample ?? []).map((p) => p.id as string);
  if (ids.length === 0) return { status: "error", message: "No sample data found in your workspace." };

  // Orders block product deletion, so remove the orders for sample products first.
  for (const table of ["production_orders", "products"] as const) {
    const column = table === "products" ? "id" : "product_id";
    const { error: delError } = await supabase.from(table).delete().in(column, ids);
    if (delError) return { status: "error", message: dbErrorMessage(delError) };
  }

  const { data: stations } = await supabase
    .from("work_stations")
    .select("id")
    .in("name", SAMPLE_WORK_STATIONS.map((s) => s.name));
  for (const station of stations ?? []) {
    const used = await Promise.all(
      ["routings", "production_orders", "batches"].map((t) =>
        supabase.from(t).select("*", { count: "exact", head: true }).eq("work_station_id", station.id),
      ),
    );
    if (used.every((r) => (r.count ?? 0) === 0)) {
      await supabase.from("work_stations").delete().eq("id", station.id);
    }
  }

  refresh();
  return ok("Sample factory removed. Anything you added yourself is unchanged.");
}

export async function clearWorkspace(confirmation: string): Promise<ActionState> {
  await requireUser();
  if (confirmation.trim() !== "DELETE") {
    return { status: "error", message: 'Type DELETE in capital letters to confirm.' };
  }
  const supabase = await createClient();
  const none = "00000000-0000-0000-0000-000000000000";
  // Orders first (they block product deletion), then products and stations;
  // everything else is removed by ON DELETE CASCADE.
  for (const table of ["production_orders", "products", "work_stations"]) {
    const { error } = await supabase.from(table).delete().neq("id", none);
    if (error) return { status: "error", message: dbErrorMessage(error) };
  }
  refresh();
  return ok("Workspace cleared. Your account and settings are unchanged.");
}

/** GDPR: deletes the signed-in user's account and all of their data (see migration 20261127). */
export async function deleteAccount(confirmation: string): Promise<ActionState> {
  const user = await requireUser();
  if (confirmation.trim().toLowerCase() !== user.email.toLowerCase()) {
    return { status: "error", message: "Type your email address exactly to confirm." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    if (error.code === "PGRST202" || error.message.includes("delete_my_account")) {
      return {
        status: "error",
        message: "Account deletion is not set up in the database yet. Run supabase/migrations/20261127000000_eoq_cap_and_account_deletion.sql in Supabase.",
      };
    }
    return { status: "error", message: dbErrorMessage(error) };
  }
  // The user no longer exists; clear the session cookies in this browser.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?account=deleted");
}
