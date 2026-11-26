"use client";

import { AppLink as Link } from "@/components/app/workspace";
import { ArrowRightIcon, CircleAlertIcon, CoinsIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import type { Insight, Severity } from "@/lib/planning/advisor";
import { cn } from "@/lib/utils";

const STYLE: Record<Severity, { icon: typeof InfoIcon; tone: string; label: string }> = {
  critical: { icon: CircleAlertIcon, tone: "bg-destructive/10 text-destructive", label: "Act now" },
  warning: { icon: TriangleAlertIcon, tone: "bg-warning-soft text-warning", label: "Check" },
  saving: { icon: CoinsIcon, tone: "bg-success-soft text-success", label: "Saving" },
  info: { icon: InfoIcon, tone: "bg-info/15 text-info", label: "Note" },
};

export function InsightList({ insights, limit }: { insights: Insight[]; limit?: number }) {
  const shown = limit ? insights.slice(0, limit) : insights;
  if (shown.length === 0) {
    return <p className="px-4 py-6 text-sm text-muted-foreground">No problems found. Plans fit capacity, stock covers the risk, and the data looks clean.</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {shown.map((insight) => {
        const s = STYLE[insight.severity];
        const Icon = s.icon;
        return (
          <li key={insight.id}>
            <Link href={insight.href} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
              <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-md", s.tone)}>
                <Icon className="size-4" />
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {insight.title}
                  <span className={cn("rounded px-1.5 py-px text-[10.5px] font-semibold", s.tone)}>{s.label}</span>
                </span>
                <span className="text-[13px] text-muted-foreground">{insight.detail}</span>
              </span>
              <ArrowRightIcon className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
