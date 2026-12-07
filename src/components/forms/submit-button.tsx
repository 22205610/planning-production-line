"use client";

import { Loader2Icon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingText,
  className,
  disabled = false,
}: {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
  /** Extra condition, e.g. the human check has not passed yet. */
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="lg" className={cn("h-10 w-full", className)} disabled={pending || disabled} aria-disabled={pending || disabled}>
      {pending ? (
        <>
          <Loader2Icon className="animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
