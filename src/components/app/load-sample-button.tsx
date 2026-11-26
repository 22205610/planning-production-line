"use client";

import { DatabaseZapIcon, Loader2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { loadSampleData } from "@/lib/actions/master-data";
import { useReadOnlyGuard } from "./workspace";

export function LoadSampleButton({ variant = "outline" }: { variant?: "outline" | "default" | "secondary" }) {
  const [pending, startTransition] = useTransition();
  const blocked = useReadOnlyGuard();
  return (
    <Button
      variant={variant}
      className="h-9"
      disabled={pending}
      onClick={() =>
        !blocked() &&
        startTransition(async () => {
          const result = await loadSampleData();
          if (result.status === "success") toast.success(result.message);
          else toast.error(result.message);
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <DatabaseZapIcon />}
      {pending ? "Loading sample…" : "Load sample factory"}
    </Button>
  );
}
