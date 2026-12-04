import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon, CheckIcon, LayoutDashboardIcon, PlayIcon } from "lucide-react";
import { RemoveSampleButton } from "@/components/app/remove-sample-button";
import { Button } from "@/components/ui/button";
import { LoadSampleButton } from "@/components/app/load-sample-button";
import { getWorkspaceCounts, type WorkspaceCounts } from "@/lib/data/master-data";
import { loadPlanningData } from "@/lib/data/planning";
import { plannedProducts } from "@/lib/planning/model";
import { DashboardOverview } from "@/components/app/dashboard-overview";
import { PageHeader } from "@/components/app/page-header";
import { PasswordUpdatedToast } from "@/components/app/password-updated-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { NAVIGATION, findModule, hrefFor } from "@/config/navigation";
import { getCurrentUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Dashboard" };

/** The order in which a planner sets up a workspace. Each step needs the one before it. */
const SETUP_STEPS = [
  { slug: "products", detail: "Add finished goods and components with costs, lead times and safety stock." },
  { slug: "bom", detail: "Link components to the products they go into, with quantity per unit." },
  { slug: "work-stations", detail: "Describe stations, shifts and breaks so capacity can be calculated." },
  { slug: "demand", detail: "Enter or import weekly demand history for each finished product." },
];

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={null}>
        <PasswordUpdatedToast />
      </Suspense>

      <PageHeader
        title="Dashboard"
        icon={LayoutDashboardIcon}
        description={
          <Suspense fallback={<Skeleton className="mt-1 h-4 w-64" />}>
            <Greeting />
          </Suspense>
        }
      />

      <section aria-labelledby="setup-heading" className="mb-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="setup-heading" className="text-sm font-semibold">
            Set up your workspace
          </h2>
          <span className="text-xs text-muted-foreground">Planning needs these four inputs</span>
        </div>
        <Suspense fallback={<SetupSteps counts={null} />}>
          <SetupStepsWithCounts />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <PlanningOverview />
      </Suspense>

      <section aria-labelledby="modules-heading">
        <h2 id="modules-heading" className="mb-3 text-sm font-semibold">
          Modules
        </h2>
        <div className="grid gap-6">
          {NAVIGATION.filter((group) => group.label !== "Overview").map(
            (group) => (
              <div key={group.label}>
                <p className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                  {group.label}
                </p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Card key={item.slug} className="gap-0 py-0">
                        <CardContent className="flex items-start gap-3 p-4">
                          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-soft text-brand">
                            <Icon className="size-4" />
                          </span>
                          <div className="grid min-w-0 gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={hrefFor(item)}
                                className="text-sm font-semibold hover:underline underline-offset-4"
                              >
                                {item.title}
                              </Link>
                            </div>
                            <p className="text-[13px] text-muted-foreground">{item.description}</p>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ),
          )}
        </div>
      </section>
    </>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  const first = user?.fullName?.split(" ")[0];
  return (
    <span>
      {first ? `Welcome, ${first}. ` : "Welcome. "}
      Your planning overview appears here once products and demand are in place.
    </span>
  );
}

async function SetupStepsWithCounts() {
  const counts = await getWorkspaceCounts();
  return <SetupSteps counts={counts} />;
}

function SetupSteps({ counts }: { counts: WorkspaceCounts | null }) {
  const done: Record<string, { n: number; label: string } | null> = counts
    ? {
        products: { n: counts.products, label: counts.products === 1 ? "product" : "products" },
        bom: { n: counts.bomItems, label: counts.bomItems === 1 ? "BOM line" : "BOM lines" },
        "work-stations": { n: counts.workStations, label: counts.workStations === 1 ? "station" : "stations" },
        demand: { n: counts.demandWeeks, label: "demand weeks" },
      }
    : { products: null, bom: null, "work-stations": null, demand: null };
  const empty = counts !== null && counts.products === 0;

  return (
    <div className="grid gap-3">
      {empty ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand-soft/50 px-4 py-3">
          <p className="text-sm">
            <span className="font-medium">Your workspace is empty.</span>{" "}
            <span className="text-muted-foreground">
              Add your own data with the four steps below, or load a sample office-furniture factory to try every page first.
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <LoadSampleButton variant="default" />
            <Button asChild variant="ghost" className="h-9">
              <Link href="/demo">
                <PlayIcon /> View the demo
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
      {counts && counts.sampleProducts > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/30 bg-info/10 px-4 py-3">
          <p className="text-sm">
            <span className="font-medium">You are using the sample factory.</span>{" "}
            <span className="text-muted-foreground">
              Explore it as long as you like. When you are ready for your own factory, remove it; anything you added yourself is kept.
            </span>
          </p>
          <RemoveSampleButton />
        </div>
      ) : null}
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SETUP_STEPS.map((step, index) => {
          const item = findModule(step.slug)!;
          const Icon = item.icon;
          const status = done[step.slug];
          const complete = status !== null && status.n > 0;
          return (
            <li key={step.slug}>
              <Link
                href={hrefFor(item)}
                className="group flex h-full flex-col gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-brand/50 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={
                      complete
                        ? "grid size-8 place-items-center rounded-md bg-success-soft text-success"
                        : "grid size-8 place-items-center rounded-md bg-muted text-foreground"
                    }
                  >
                    {complete ? <CheckIcon className="size-4" /> : <Icon className="size-4" />}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground tabular">Step {index + 1}</span>
                </div>
                <div className="grid gap-1">
                  <span className="text-sm font-semibold">{item.title}</span>
                  <span className="text-[13px] text-muted-foreground">{step.detail}</span>
                </div>
                <span className="mt-auto flex items-center justify-between gap-2 text-[13px]">
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    Open <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  {status ? (
                    <span className={complete ? "font-mono text-xs text-success tabular" : "text-xs text-muted-foreground"}>
                      {complete ? `${status.n} ${status.label}` : "Not started"}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

async function PlanningOverview() {
  const data = await loadPlanningData();
  if (plannedProducts(data).length === 0) return null;
  return (
    <section aria-labelledby="overview-heading" className="mb-8">
      <h2 id="overview-heading" className="mb-3 text-sm font-semibold">
        Planning overview
      </h2>
      <DashboardOverview data={data} />
    </section>
  );
}
