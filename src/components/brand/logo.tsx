import { cn } from "@/lib/utils";

/** LinePlan mark: three staggered bars, like orders on a production schedule. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid size-8 shrink-0 place-items-center rounded-md bg-brand text-white",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="currentColor">
        <rect x="3" y="4.5" width="11" height="3.5" rx="1" />
        <rect x="7" y="10.25" width="13" height="3.5" rx="1" />
        <rect x="4.5" y="16" width="9" height="3.5" rx="1" />
      </svg>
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
