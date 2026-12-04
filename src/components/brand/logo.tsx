import { cn } from "@/lib/utils";

/**
 * LinePlan mark: an "L"-shaped chart axis holding two staggered bars, like orders on a
 * production schedule (a small Gantt chart). The axis keeps it from reading as a menu icon.
 */
export function LogoGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M5 4.5v13.75c0 .69.56 1.25 1.25 1.25H19.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="8.5" y="6.25" width="7.5" height="3.25" rx="1.2" fill="currentColor" />
      <rect x="11" y="11.75" width="7.5" height="3.25" rx="1.2" fill="currentColor" opacity="0.72" />
    </svg>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#ff8a3d] to-[#d4570c] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_1px_2px_rgb(0_0_0/0.2)] ring-1 ring-black/10 transition-[filter] duration-150 group-hover/logo:brightness-110",
        className,
      )}
      aria-hidden="true"
    >
      <LogoGlyph className="size-[68%]" />
    </span>
  );
}

export function Logo({
  className,
  subtitle = false,
  tone = "default",
}: {
  className?: string;
  subtitle?: boolean;
  tone?: "default" | "inverted";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-[15px] font-semibold tracking-tight",
            tone === "inverted" ? "text-white" : "text-foreground",
          )}
        >
          LinePlan
        </span>
        {subtitle ? (
          <span
            className={cn(
              "mt-1 text-[11px]",
              tone === "inverted" ? "text-sidebar-foreground" : "text-muted-foreground",
            )}
          >
            Production planning &amp; MRP
          </span>
        ) : null}
      </span>
    </span>
  );
}
