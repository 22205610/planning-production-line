import Link from "next/link";
import { ChartLineIcon } from "lucide-react";
import { LoadSampleButton } from "@/components/app/load-sample-button";
import { EmptyState } from "@/components/data/empty-state";
import { Button } from "@/components/ui/button";

/** Shown on planning pages when no product has demand history yet. */
export function PlanningEmpty({ hasProducts }: { hasProducts: boolean }) {
  return (
    <EmptyState
      icon={ChartLineIcon}
      title="Planning needs demand history"
      actions={
        <>
          <Button asChild className="h-9">
            <Link href={hasProducts ? "/app/demand" : "/app/products"}>{hasProducts ? "Add demand data" : "Add products"}</Link>
          </Button>
          {!hasProducts ? <LoadSampleButton /> : null}
        </>
      }
    >
      Forecasts, schedules and capacity plans start from weekly demand. Add at least 8 weeks of demand for a
      product, or load the sample factory.
    </EmptyState>
  );
}
