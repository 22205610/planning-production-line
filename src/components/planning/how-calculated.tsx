"use client";

import { ChevronDownIcon, SigmaIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Collapsible panel that shows the formula and the actual numbers behind a result. */
export function HowCalculated({ title = "How this was calculated", children, defaultOpen = false }: { title?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium"
      >
        <SigmaIcon className="size-4 text-brand" />
        {title}
        <ChevronDownIcon className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="grid gap-3 border-t border-border px-4 py-4 text-[13px] leading-relaxed">{children}</div> : null}
    </div>
  );
}

/** A formula line followed by the same line with numbers substituted. */
export function Formula({ label, formula, substituted, result }: { label?: string; formula: ReactNode; substituted?: ReactNode; result?: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      {label ? <p className="text-xs text-muted-foreground">{label}</p> : null}
      <p className="font-mono">{formula}</p>
      {substituted ? <p className="font-mono text-muted-foreground">= {substituted}</p> : null}
      {result ? (
        <p className="font-mono">
          = <span className="font-semibold text-brand">{result}</span>
        </p>
      ) : null}
    </div>
  );
}
