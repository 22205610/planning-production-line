import { CircleAlertIcon, CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function FormMessage({
  tone,
  children,
  className,
}: {
  tone: "error" | "success" | "info" | "warning";
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "success" ? CircleCheckIcon : tone === "warning" ? TriangleAlertIcon : CircleAlertIcon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
        tone === "error" && "border-destructive/30 bg-destructive/10 text-destructive",
        tone === "success" && "border-success/30 bg-success-soft text-success",
        tone === "info" && "border-border bg-muted text-foreground",
        tone === "warning" && "border-warning/30 bg-warning-soft text-foreground [&>svg]:text-warning",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
