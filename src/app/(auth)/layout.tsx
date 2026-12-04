import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

/** Sample FPR (P = 3) schedule shown on the brand panel. Values are worked out by hand:
 *  opening stock 40, safety stock 20, capacity 400 units/week. */
const SAMPLE = [
  { week: 1, gross: 120, receipt: 345, onHand: 265 },
  { week: 2, gross: 135, receipt: 0, onHand: 130 },
  { week: 3, gross: 110, receipt: 0, onHand: 20 },
  { week: 4, gross: 150, receipt: 450, onHand: 320 },
  { week: 5, gross: 140, receipt: 0, onHand: 180 },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col">
        <div className="bg-grid absolute inset-0" aria-hidden="true" />
        <div className="relative flex flex-1 flex-col justify-between gap-10 p-10 xl:p-14">
          <Link href="/" className="group/logo -mx-1.5 w-fit rounded-lg px-1.5 py-1 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sidebar-ring">
            <Logo tone="inverted" subtitle />
          </Link>

          <div className="grid max-w-lg gap-8">
            <div className="grid gap-3">
              <p className="text-xs font-medium tracking-[0.14em] text-sidebar-primary uppercase">
                Plan · Explode · Load · Track
              </p>
              <h2 className="text-3xl leading-tight font-semibold text-white xl:text-4xl">
                Planning production lines, from forecast to shop floor.
              </h2>
              <p className="text-[15px] leading-relaxed">
                Forecast demand, compare L4L, EOQ and FPR on cost, explode your bill of
                materials and see the load on every work station before it reaches the shop floor.
              </p>
            </div>

            <figure className="rounded-lg border border-sidebar-border bg-white/[0.03] p-4">
              <figcaption className="mb-3 flex items-center justify-between text-xs">
                <span className="font-medium text-white">Office Chair OC-200 · FPR (P = 3)</span>
                <span>Sample data</span>
              </figcaption>
              <div className="overflow-x-auto">
                <table className="w-full font-mono text-xs tabular">
                  <thead>
                    <tr className="text-left text-[11px] text-sidebar-foreground/80">
                      <th className="py-1.5 pr-3 font-normal">Week</th>
                      {SAMPLE.map((r) => (
                        <th key={r.week} className="px-2 py-1.5 text-right font-normal">
                          {r.week}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-sidebar-foreground">
                    <tr className="border-t border-sidebar-border">
                      <td className="py-1.5 pr-3 font-sans">Gross requirement</td>
                      {SAMPLE.map((r) => (
                        <td key={r.week} className="px-2 py-1.5 text-right">{r.gross}</td>
                      ))}
                    </tr>
                    <tr className="border-t border-sidebar-border">
                      <td className="py-1.5 pr-3 font-sans">Planned receipt</td>
                      {SAMPLE.map((r) => (
                        <td
                          key={r.week}
                          className={
                            r.receipt > 400
                              ? "px-2 py-1.5 text-right font-medium text-warning"
                              : r.receipt
                                ? "px-2 py-1.5 text-right font-medium text-sidebar-primary"
                                : "px-2 py-1.5 text-right opacity-50"
                          }
                        >
                          {r.receipt || "–"}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t border-sidebar-border">
                      <td className="py-1.5 pr-3 font-sans">Projected on hand</td>
                      {SAMPLE.map((r) => (
                        <td key={r.week} className="px-2 py-1.5 text-right">{r.onHand}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs">
                <span className="text-warning">Week 4:</span> 450 units planned against a capacity of 400.
              </p>
            </figure>
          </div>

          <p className="flex gap-4 text-xs">
            <span>© 2026 LinePlan</span>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/demo" className="hover:text-white">Try the demo</Link>
          </p>
        </div>
      </aside>

      <main className="flex flex-col">
        <div className="flex items-center justify-between px-4 py-4 sm:px-8">
          <Link href="/" className="group/logo rounded-lg px-1 py-0.5 transition-colors hover:bg-muted lg:invisible">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:px-8 sm:pt-12 lg:items-center lg:pt-0">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
