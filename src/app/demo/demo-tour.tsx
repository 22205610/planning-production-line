import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { findModule } from "@/config/navigation";

/** Suggested path through the demo, in the order a planner works. */
const TOUR = [
  { slug: "forecasting", hint: "See how the most accurate method is picked, and the data error it warns about." },
  { slug: "cost-analysis", hint: "Compare five lot-sizing methods on the same forecast." },
  { slug: "mrp", hint: "Follow chair demand down to fabric, foam and castors." },
  { slug: "capacity", hint: "Check the load on each work station, week by week." },
  { slug: "insights", hint: "Read ranked advice: savings, risks and safety stock." },
  { slug: "orders", hint: "Open an order to see batches, scrap and its finish date." },
];

export function DemoTour() {
  return (
    <section aria-labelledby="tour-heading" className="mt-8">
      <h2 id="tour-heading" className="mb-3 text-sm font-semibold">
        Suggested tour
      </h2>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TOUR.map((step, i) => {
          const item = findModule(step.slug)!;
          const Icon = item.icon;
          return (
            <li key={step.slug}>
              <Link
                href={`/demo/${step.slug}`}
                className="group flex h-full items-start gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-brand/50"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-soft text-brand">
                  <Icon className="size-4" />
                </span>
                <span className="grid gap-1">
                  <span className="text-sm font-semibold">
                    <span className="mr-1.5 font-mono text-xs text-muted-foreground tabular">{i + 1}.</span>
                    {item.title}
                  </span>
                  <span className="text-[13px] text-muted-foreground">{step.hint}</span>
                </span>
                <ArrowRightIcon className="mt-1 ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
