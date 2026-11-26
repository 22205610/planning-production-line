import Link from "next/link";
import {
  ArrowRightIcon,
  BoxesIcon,
  CalendarRangeIcon,
  CheckIcon,
  ClipboardListIcon,
  GaugeIcon,
  SparklesIcon,
  TrendingUpIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";

/*
 * Sample schedule used in the hero preview: Office Chair OC-200, FPR with P = 3.
 * Opening stock 40, safety stock 20, capacity 400 units/week. Worked out by hand:
 * NR_t = max(0, GR_t + SS − OH_{t−1}); an order covers NR_t plus the next two weeks.
 */
const WEEKS = [
  { week: 1, gross: 120, receipt: 345, onHand: 265 },
  { week: 2, gross: 135, receipt: 0, onHand: 130 },
  { week: 3, gross: 110, receipt: 0, onHand: 20 },
  { week: 4, gross: 150, receipt: 450, onHand: 320 },
  { week: 5, gross: 140, receipt: 0, onHand: 180 },
  { week: 6, gross: 160, receipt: 0, onHand: 20 },
  { week: 7, gross: 130, receipt: 275, onHand: 165 },
  { week: 8, gross: 145, receipt: 0, onHand: 20 },
];
const CAPACITY = 400;

const FEATURES = [
  {
    icon: TrendingUpIcon,
    title: "Demand forecasting",
    body: "Weighted moving average, exponential smoothing and Holt models, with MAD and MAPE so you know how far to trust each forecast.",
  },
  {
    icon: CalendarRangeIcon,
    title: "Lot sizing",
    body: "Lot-for-Lot, EOQ, Fixed Period Requirements, Silver-Meal and the optimal Wagner-Whitin plan, compared on setup, holding and production cost.",
  },
  {
    icon: BoxesIcon,
    title: "MRP explosion",
    body: "Multi-level bill of materials explosion with netting, lot sizing and lead-time offsets for every component.",
  },
  {
    icon: GaugeIcon,
    title: "Capacity planning",
    body: "Load against available time for every work station and week, with overloads flagged before orders are released.",
  },
  {
    icon: ClipboardListIcon,
    title: "Shop-floor tracking",
    body: "Production orders, batches, inventory movements and quality: scrap rate, rework and first-pass yield.",
  },
  {
    icon: SparklesIcon,
    title: "AI Insights",
    body: "Automatic forecast model selection, anomaly checks, safety stock for a service level, stockout risk simulation and plain-language advice.",
  },
];

const STEPS = [
  { title: "Enter your data", body: "Products, bill of materials, work stations and weekly demand. Type it in or import from Excel." },
  { title: "Forecast demand", body: "The best-fitting model is picked by backtesting on your own history." },
  { title: "Plan and compare", body: "Build schedules with each lot-sizing method, explode them through MRP and check capacity." },
  { title: "Track execution", body: "Release orders, record batches and quality, and watch inventory against the plan." },
];

const METHODS = [
  "Lot-for-Lot",
  "EOQ",
  "Fixed Period Requirements",
  "Silver-Meal",
  "Wagner-Whitin",
  "Weighted moving average",
  "Exponential smoothing",
  "Holt & Holt-Winters",
  "Multi-level MRP",
  "Capacity requirements planning",
  "Monte Carlo risk simulation",
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Features />
        <HowItWorks />
        <ShowYourWorking />
        <CallToAction />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/85 backdrop-blur supports-[backdrop-filter]:bg-card/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="rounded-md" aria-label="LinePlan home">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#how-it-works" className="hover:text-foreground">How it works</a>
          <a href="#methods" className="hover:text-foreground">Methods</a>
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <Button asChild variant="ghost" className="hidden h-9 sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild className="h-9 px-3.5">
            <Link href="/register">Create account</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border bg-background">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:py-20">
        <div className="grid gap-6">
          <p className="w-fit rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            Production planning, MRP and capacity in one workspace
          </p>
          <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">
            Plan production lines with numbers you can{" "}
            <span className="text-brand">check</span>.
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
            LinePlan turns demand, bills of materials and work-station data into weekly production
            plans. Compare methods on cost, see capacity problems early, and open the working behind
            every figure.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-11 px-5 text-[15px]">
              <Link href="/register">
                Create free account <ArrowRightIcon />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5 text-[15px]">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
          <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {["Private workspace per account", "Textbook methods, tested", "Light and dark mode", "Works on phone and desktop"].map(
              (item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckIcon className="size-4 text-success" /> {item}
                </li>
              ),
            )}
          </ul>
        </div>
        <SchedulePreview />
      </div>
    </section>
  );
}

function SchedulePreview() {
  const overloaded = WEEKS.filter((w) => w.receipt > CAPACITY);
  return (
    <figure className="min-w-0 rounded-xl border border-border bg-card shadow-[0_12px_40px_-12px_rgb(20_29_39/0.18)]">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <figcaption className="ml-2 truncate text-xs text-muted-foreground">
          Production Schedule · Office Chair OC-200 · FPR (P = 3)
        </figcaption>
        <span className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
          Sample data
        </span>
      </div>

      <div className="grid grid-cols-3 gap-px border-b border-border bg-border">
        <Kpi label="Orders placed" value="3" note="weeks 1, 4, 7" />
        <Kpi label="Units planned" value="1,070" note="8 weeks" />
        <Kpi label="Capacity alerts" value={String(overloaded.length)} note={`over ${CAPACITY} / week`} tone="warning" />
      </div>

      <div className="overflow-x-auto px-4 py-3">
        <table className="w-full min-w-[480px] text-xs">
          <thead>
            <tr className="text-muted-foreground">
              <th className="py-2 pr-3 text-left font-medium">Week</th>
              {WEEKS.map((w) => (
                <th key={w.week} className="px-1.5 py-2 text-right font-mono font-medium tabular">
                  {w.week}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular">
            <Row label="Gross requirement" values={WEEKS.map((w) => w.gross)} />
            <tr className="border-t border-border">
              <td className="py-2 pr-3 font-sans text-muted-foreground">Planned receipt</td>
              {WEEKS.map((w) => (
                <td
                  key={w.week}
                  className={
                    w.receipt > CAPACITY
                      ? "rounded bg-warning-soft px-1.5 py-2 text-right font-semibold text-warning"
                      : w.receipt
                        ? "px-1.5 py-2 text-right font-semibold text-brand"
                        : "px-1.5 py-2 text-right text-muted-foreground/60"
                  }
                >
                  {w.receipt || "–"}
                </td>
              ))}
            </tr>
            <Row label="Projected on hand" values={WEEKS.map((w) => w.onHand)} />
          </tbody>
        </table>
      </div>

      <div className="grid gap-2 border-t border-border px-4 py-3 text-xs sm:grid-cols-2">
        <p className="flex items-start gap-2">
          <span className="mt-1 size-2 shrink-0 rounded-full bg-warning" />
          <span>
            <span className="font-medium">Week 4</span>
            <span className="text-muted-foreground"> plans 450 units against a capacity of 400. Move 50 units to week 3?</span>
          </span>
        </p>
        <p className="flex items-start gap-2">
          <span className="mt-1 size-2 shrink-0 rounded-full bg-success" />
          <span className="text-muted-foreground">
            Projected stock never falls below the safety stock of <span className="font-medium text-foreground">20</span>.
          </span>
        </p>
      </div>
    </figure>
  );
}

function Kpi({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "warning" }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-mono text-lg font-semibold tabular ${tone === "warning" ? "text-warning" : ""}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{note}</p>
    </div>
  );
}

function Row({ label, values }: { label: string; values: number[] }) {
  return (
    <tr className="border-t border-border first:border-t-0">
      <td className="py-2 pr-3 font-sans text-muted-foreground">{label}</td>
      {values.map((v, i) => (
        <td key={i} className="px-1.5 py-2 text-right">
          {v}
        </td>
      ))}
    </tr>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="mb-10 grid max-w-2xl gap-3">
          <p className="text-xs font-semibold tracking-[0.12em] text-brand uppercase">What it covers</p>
          <h2 className="text-3xl font-semibold tracking-tight">From demand history to the shop floor</h2>
          <p className="text-muted-foreground">
            Each module feeds the next, so a change in demand flows through the forecast, the plan,
            component requirements and work-station load.
          </p>
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="grid content-start gap-3 bg-card p-6">
              <span className="grid size-9 place-items-center rounded-md bg-brand-soft text-brand">
                <Icon className="size-[18px]" />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-16 border-b border-border bg-background">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="mb-10 grid max-w-2xl gap-3">
          <p className="text-xs font-semibold tracking-[0.12em] text-brand uppercase">How it works</p>
          <h2 className="text-3xl font-semibold tracking-tight">Four steps, in the order planners work</h2>
        </div>
        <ol className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid content-start gap-2 border-t-2 border-foreground/80 pt-4">
              <span className="font-mono text-sm text-brand tabular">0{index + 1}</span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ShowYourWorking() {
  return (
    <section id="methods" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-20">
        <div className="grid content-start gap-5">
          <p className="text-xs font-semibold tracking-[0.12em] text-brand uppercase">Show your working</p>
          <h2 className="text-3xl font-semibold tracking-tight">Every result opens its calculation</h2>
          <p className="text-muted-foreground">
            Results come with the formula and the numbers that went into it, so a planner, supervisor
            or auditor can check any figure by hand. The planning engine is tested against worked
            examples from standard operations-management textbooks.
          </p>
          <ul className="flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <li key={m} className="rounded-md border border-border bg-background px-2.5 py-1 text-[13px]">
                {m}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid content-start gap-4">
          <div className="rounded-xl border border-border bg-background p-5">
            <p className="mb-3 text-xs font-medium text-muted-foreground">Economic Order Quantity · sample product</p>
            <p className="font-mono text-[15px] leading-8 tabular">
              Q* = √(2DS ÷ H)
              <br />
              <span className="text-muted-foreground">= √(2 × 7,085 × 180 ÷ 78)</span>
              <br />
              <span className="text-muted-foreground">= √32,700 ≈ 180.83</span>
              <br />= <span className="font-semibold text-brand">181 units</span>{" "}
              <span className="font-sans text-xs text-muted-foreground">(rounded up)</span>
            </p>
            <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4 text-xs">
              <div>
                <dt className="text-muted-foreground">D, annual demand (136.25 / wk × 52)</dt>
                <dd className="font-mono tabular">7,085 units</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">S, setup cost</dt>
                <dd className="font-mono tabular">$180 / order</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">H, holding cost</dt>
                <dd className="font-mono tabular">$78 / unit / yr</dd>
              </div>
            </dl>
          </div>
          <div className="rounded-xl border border-border bg-background p-5">
            <p className="mb-3 text-xs font-medium text-muted-foreground">MRP netting · every week t</p>
            <p className="font-mono text-[15px] leading-8 tabular">
              NR<sub>t</sub> = max(0, GR<sub>t</sub> + SS − (OH<sub>t−1</sub> + SR<sub>t</sub>))
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Net requirement from gross requirement, safety stock, projected on hand and scheduled
              receipts.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function CallToAction() {
  return (
    <section className="relative overflow-hidden bg-sidebar text-sidebar-foreground">
      <div className="bg-grid absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="grid max-w-xl gap-2">
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Set up your planning workspace
          </h2>
          <p>Create an account and add your first product. Your data stays private to your account.</p>
        </div>
        <Button asChild size="lg" className="h-11 bg-sidebar-primary px-5 text-[15px] text-sidebar-primary-foreground hover:bg-sidebar-primary/90">
          <Link href="/register">
            Create free account <ArrowRightIcon />
          </Link>
        </Button>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo subtitle />
        <p>Planning of Production Lines · Capstone project, Cyprus International University</p>
      </div>
    </footer>
  );
}
