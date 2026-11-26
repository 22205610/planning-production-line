/** Row shapes of the database tables (see supabase/migrations). Numeric columns arrive as numbers. */

export type ProductType = "finished" | "component" | "raw";

export type Product = {
  id: string;
  code: string;
  name: string;
  type: ProductType;
  unit: string;
  unit_cost: number;
  setup_cost: number;
  holding_cost_year: number;
  lead_time_weeks: number;
  safety_stock: number;
  opening_stock: number;
  weekly_capacity: number | null;
  expected_scrap_rate: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type BomItem = {
  id: string;
  parent_id: string;
  component_id: string;
  qty_per_unit: number;
};

export type WorkStation = {
  id: string;
  name: string;
  stations_available: number;
  shift_min: number;
  breaks_min: number;
  maintenance_min: number;
  working_days_per_week: number;
};

export type Routing = {
  id: string;
  product_id: string;
  work_station_id: string;
  sequence: number;
  setup_time_min: number;
  standard_cycle_time_min: number;
};

export type DemandPoint = {
  id: string;
  product_id: string;
  period_start: string; // ISO date (Monday), e.g. "2026-11-23"
  quantity: number;
};

export type Settings = {
  currency: string;
  weeks_per_year: number;
  working_days_per_week: number;
  holding_cost_basis: "ending" | "average";
  eoq_rounding: "up" | "nearest";
  eoq_use_multiples: boolean;
  /** Cap EOQ orders at the product's weekly capacity (never below the net requirement). */
  eoq_cap_at_capacity: boolean;
  default_service_level: number;
  forecast_holdout_share: number;
};

export const DEFAULT_SETTINGS: Settings = {
  currency: "USD",
  weeks_per_year: 52,
  working_days_per_week: 5,
  holding_cost_basis: "ending",
  eoq_rounding: "up",
  eoq_use_multiples: true,
  eoq_cap_at_capacity: false,
  default_service_level: 0.95,
  forecast_holdout_share: 0.25,
};

export const PRODUCT_TYPE_LABEL: Record<ProductType, string> = {
  finished: "Finished good",
  component: "Component",
  raw: "Raw material",
};

export type OrderStatus = "planned" | "released" | "in_progress" | "completed" | "cancelled";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  planned: "Planned",
  released: "Released",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export type ProductionOrder = {
  id: string;
  order_no: string;
  product_id: string;
  work_station_id: string | null;
  units_required: number;
  expected_scrap_rate: number;
  units_to_start: number;
  start_date: string | null;
  queue_time_min: number;
  status: OrderStatus;
  planned_finish: string | null;
  notes: string | null;
  created_at: string;
};

export type Batch = {
  id: string;
  order_id: string;
  work_station_id: string | null;
  started_at: string;
  finished_at: string | null;
  setup_time_min: number;
  units_started: number;
  units_produced: number;
  defective: number;
  second_pass: number;
  scrapped: number;
  notes: string | null;
};

export type InventoryTransactionRow = {
  id: string;
  product_id: string;
  occurred_on: string;
  type: "receipt" | "issue" | "adjustment";
  quantity: number;
  reference: string | null;
  note: string | null;
  created_at: string;
};

export type Reservation = {
  id: string;
  product_id: string;
  order_id: string | null;
  quantity: number;
  released: boolean;
  created_at: string;
};
