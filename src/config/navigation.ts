import {
  BoxesIcon,
  CalendarRangeIcon,
  ChartLineIcon,
  ClipboardListIcon,
  CogIcon,
  FactoryIcon,
  GaugeIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  NetworkIcon,
  PackageIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TrendingUpIcon,
  WalletIcon,
  WarehouseIcon,
} from "lucide-react";

export type NavItem = {
  /** URL segment under /app ("" = dashboard). */
  slug: string;
  title: string;
  icon: LucideIcon;
  /** One sentence shown on the module page and in the dashboard. */
  description: string;
  /** Build phase in PLAN.md that delivers the module. */
  phase: number;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAVIGATION: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        slug: "",
        title: "Dashboard",
        icon: LayoutDashboardIcon,
        description: "Key numbers, alerts and recommendations across all products.",
        phase: 4,
      },
    ],
  },
  {
    label: "Master data",
    items: [
      {
        slug: "products",
        title: "Products",
        icon: PackageIcon,
        description: "Finished goods and components with costs, lead times, safety stock and capacity.",
        phase: 2,
      },
      {
        slug: "bom",
        title: "Bill of Materials",
        icon: NetworkIcon,
        description: "Which components, and how many of each, go into every product.",
        phase: 2,
      },
      {
        slug: "work-stations",
        title: "Work Stations",
        icon: FactoryIcon,
        description: "Stations, shifts, breaks, maintenance and the available time they give you.",
        phase: 2,
      },
      {
        slug: "demand",
        title: "Demand Data",
        icon: ChartLineIcon,
        description: "Weekly demand history, entered by hand or imported from Excel.",
        phase: 2,
      },
    ],
  },
  {
    label: "Planning",
    items: [
      {
        slug: "forecasting",
        title: "Forecasting",
        icon: TrendingUpIcon,
        description: "Forecast future demand and see how accurate each method has been.",
        phase: 4,
      },
      {
        slug: "schedule",
        title: "Production Schedule",
        icon: CalendarRangeIcon,
        description: "Weekly plans with Lot-for-Lot, EOQ, FPR, Silver-Meal and Wagner-Whitin.",
        phase: 4,
      },
      {
        slug: "mrp",
        title: "MRP Explosion",
        icon: BoxesIcon,
        description: "Component requirements for every week, offset by lead time.",
        phase: 4,
      },
      {
        slug: "capacity",
        title: "Capacity (CRP)",
        icon: GaugeIcon,
        description: "Load against capacity for each work station and week.",
        phase: 4,
      },
      {
        slug: "cost-analysis",
        title: "Cost Analysis",
        icon: WalletIcon,
        description: "Setup, holding and production cost of every method, side by side.",
        phase: 4,
      },
    ],
  },
  {
    label: "Shop floor",
    items: [
      {
        slug: "orders",
        title: "Production Orders",
        icon: ClipboardListIcon,
        description: "Order progress, batches, work in progress and finish dates.",
        phase: 5,
      },
      {
        slug: "inventory",
        title: "Inventory",
        icon: WarehouseIcon,
        description: "Receipts, issues, reservations and available stock.",
        phase: 5,
      },
      {
        slug: "quality",
        title: "Quality",
        icon: ShieldCheckIcon,
        description: "Defects, rework, scrap rate and first-pass yield.",
        phase: 5,
      },
    ],
  },
  {
    label: "Intelligence",
    items: [
      {
        slug: "insights",
        title: "AI Insights",
        icon: SparklesIcon,
        description: "Auto-forecast, anomaly checks, safety stock, risk simulation and advice.",
        phase: 6,
      },
    ],
  },
];

export const ACCOUNT_ITEMS: NavItem[] = [
  {
    slug: "settings",
    title: "Settings",
    icon: CogIcon,
    description: "Planning conventions: time units, holding cost basis, EOQ rounding and more.",
    phase: 2,
  },
];

export const ALL_MODULES: NavItem[] = [...NAVIGATION.flatMap((g) => g.items), ...ACCOUNT_ITEMS];

export function hrefFor(item: NavItem): string {
  return item.slug ? `/app/${item.slug}` : "/app";
}

export function findModule(slug: string): NavItem | undefined {
  return ALL_MODULES.find((m) => m.slug === slug);
}
