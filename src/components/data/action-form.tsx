"use client";

import { Loader2Icon } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { IDLE, type ActionState } from "@/lib/actions/result";
import { useReadOnlyGuard } from "@/components/app/workspace";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** An inline form bound to a Server Action; keeps field values after errors and toasts on success. */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  children,
}: {
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  children: (state: ActionState) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const handled = useRef<number | undefined>(undefined);
  const blocked = useReadOnlyGuard();

  useEffect(() => {
    if (state.status === "success" && state.successKey !== handled.current) {
      handled.current = state.successKey;
      toast.success(state.message ?? "Saved.");
    }
  }, [state]);

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (blocked()) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {children(state)}
      <div>
        <Button type="submit" className="h-9 min-w-32" disabled={pending}>
          {pending ? (
            <>
              <Loader2Icon className="animate-spin" /> {pendingLabel}
            </>
          ) : (
            submitLabel
          )}
        </Button>
      </div>
    </form>
  );
}
