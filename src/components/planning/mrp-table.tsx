import { weekLabel } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { LotSizingPeriod } from "@/lib/planning/lot-sizing";
import { cn } from "@/lib/utils";

/** The classic MRP record: one column per week, one row per quantity. */
export function MrpTable({
  periods,
  weeks,
  openingStock,
  showScheduled = true,
  compact = false,
}: {
  periods: LotSizingPeriod[];
  weeks: string[];
  openingStock: number;
  showScheduled?: boolean;
  compact?: boolean;
}) {
  const rows: { key: keyof LotSizingPeriod; label: string; hint: string; emphasis?: boolean }[] = [
    { key: "grossRequirement", label: "Gross requirement", hint: "GR" },
    ...(showScheduled ? [{ key: "scheduledReceipt" as const, label: "Scheduled receipts", hint: "SR" }] : []),
    { key: "projectedOnHand", label: "Projected on hand", hint: "OH" },
    { key: "netRequirement", label: "Net requirement", hint: "NR" },
    { key: "plannedReceipt", label: "Planned order receipt", hint: "POR", emphasis: true },
    { key: "plannedRelease", label: "Planned order release", hint: "POL", emphasis: true },
  ];
  const cell = compact ? "px-2 py-1.5" : "px-2.5 py-2";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className={cn("sticky left-0 z-10 bg-card text-left font-medium", cell)}>Week</th>
            <th className={cn("text-right font-medium", cell)} title="Opening stock before week 1">
              Start
            </th>
            {weeks.map((w, i) => (
              <th key={w} className={cn("text-right font-mono font-medium tabular", cell)} title={w}>
                {compact ? i + 1 : weekLabel(w).replace(" ", " · ")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular">
          {rows.map((row) => (
            <tr key={row.key} className={cn(row.emphasis && "bg-brand-soft/40")}>
              <td className={cn("sticky left-0 z-10 border-t border-border bg-card font-sans whitespace-nowrap", cell, row.emphasis && "bg-brand-soft/60 font-medium")}>
                {row.label} <span className="text-xs text-muted-foreground">{row.hint}</span>
              </td>
              <td className={cn("border-t border-border text-right text-muted-foreground", cell)}>
                {row.key === "projectedOnHand" ? formatNumber(openingStock) : ""}
              </td>
              {periods.map((p) => {
                const value = p[row.key] as number;
                const over = row.key === "plannedRelease" && p.overCapacity;
                return (
                  <td
                    key={p.period}
                    className={cn(
                      "border-t border-border text-right",
                      cell,
                      value === 0 && row.key !== "projectedOnHand" && "text-muted-foreground/45",
                      row.emphasis && value > 0 && "font-semibold text-brand",
                      over && "bg-warning-soft text-warning",
                    )}
                    title={over ? "Above weekly capacity" : undefined}
                  >
                    {value === 0 && row.key !== "projectedOnHand" ? "·" : formatNumber(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
