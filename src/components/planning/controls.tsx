"use client";

import type { ReactNode } from "react";
import { SelectField, type Option } from "@/components/data/inputs";
import { cn } from "@/lib/utils";

export function ControlBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-3">{children}</div>;
}

export function Control({ id, label, children, className }: { id: string; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

export function ControlSelect({
  id,
  label,
  value,
  onChange,
  options,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  className?: string;
}) {
  return (
    <Control id={id} label={label} className={className}>
      <SelectField id={id} value={value} onValueChange={onChange} options={options} />
    </Control>
  );
}

/** Segmented buttons, e.g. lot-sizing method tabs. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; badge?: ReactNode }[];
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors",
              value === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.badge}
          </button>
        ))}
      </div>
    </div>
  );
}

export const HORIZON_OPTIONS = [8, 12, 16, 26].map((n) => ({ value: String(n), label: `${n} weeks` }));

export function Kpi({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: "warning" | "success" | "brand" }) {
  return (
    <div className="min-w-0 bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-0.5 truncate font-mono text-lg font-semibold tabular",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
          tone === "brand" && "text-brand",
        )}
      >
        {value}
      </p>
      {note ? <p className="truncate text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function KpiRow({ children, columns = 4 }: { children: ReactNode; columns?: 3 | 4 | 5 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border",
        columns === 3 && "lg:grid-cols-3",
        columns === 4 && "lg:grid-cols-4",
        columns === 5 && "lg:grid-cols-5",
      )}
    >
      {children}
    </div>
  );
}
