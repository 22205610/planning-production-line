"use client";

import { useState } from "react";
import { ControlBar, ControlSelect, HORIZON_OPTIONS } from "@/components/planning/controls";
import { METHOD_NAMES, type LotSizingMethod } from "@/lib/planning/lot-sizing";
import type { TopLevelChoice } from "@/lib/planning/model";

export type PlanOptions = { horizon: number; topMethod: TopLevelChoice; componentMethod: LotSizingMethod; fprPeriods: number };

export const DEFAULT_PLAN_OPTIONS: PlanOptions = { horizon: 12, topMethod: "CHEAPEST", componentMethod: "L4L", fprPeriods: 3 };

export function usePlanOptions() {
  return useState<PlanOptions>(DEFAULT_PLAN_OPTIONS);
}

const methodOptions = (Object.keys(METHOD_NAMES) as LotSizingMethod[]).map((m) => ({ value: m, label: METHOD_NAMES[m] }));

export function PlanOptionsBar({ value, onChange }: { value: PlanOptions; onChange: (v: PlanOptions) => void }) {
  return (
    <ControlBar>
      <ControlSelect
        id="po-top"
        label="Products with demand"
        value={value.topMethod}
        onChange={(v) => onChange({ ...value, topMethod: v as TopLevelChoice })}
        options={[{ value: "CHEAPEST", label: "Cheapest method per product" }, ...methodOptions]}
        className="w-full sm:w-60"
      />
      <ControlSelect
        id="po-comp"
        label="Components and materials"
        value={value.componentMethod}
        onChange={(v) => onChange({ ...value, componentMethod: v as LotSizingMethod })}
        options={methodOptions}
        className="w-full sm:w-60"
      />
      <ControlSelect
        id="po-fpr"
        label="FPR period (P)"
        value={String(value.fprPeriods)}
        onChange={(v) => onChange({ ...value, fprPeriods: Number(v) })}
        options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} weeks` }))}
        className="w-36"
      />
      <ControlSelect
        id="po-horizon"
        label="Horizon"
        value={String(value.horizon)}
        onChange={(v) => onChange({ ...value, horizon: Number(v) })}
        options={HORIZON_OPTIONS}
        className="w-32"
      />
    </ControlBar>
  );
}
