"use client";

import { Loader2Icon } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IDLE, type ActionState } from "@/lib/actions/result";
import { cn } from "@/lib/utils";
import { useReadOnlyGuard } from "@/components/app/workspace";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * A dialog with a form that submits to a Server Action.
 * - Fields keep their values when the server returns an error.
 * - On success it shows a toast and closes.
 * - A fresh form state is created every time the dialog opens.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  submitLabel,
  pendingLabel = "Saving…",
  submitDisabled = false,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  /** Disable the submit button, for example when there is nothing to choose. */
  submitDisabled?: boolean;
  className?: string;
  children: (state: ActionState) => ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[92dvh] overflow-y-auto sm:max-w-lg", className)}>
        {open ? (
          <FormBody
            title={title}
            description={description}
            action={action}
            submitLabel={submitLabel}
            pendingLabel={pendingLabel}
            submitDisabled={submitDisabled}
            onDone={() => onOpenChange(false)}
          >
            {children}
          </FormBody>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormBody({
  title,
  description,
  action,
  submitLabel,
  pendingLabel,
  submitDisabled,
  onDone,
  children,
}: {
  title: string;
  description?: ReactNode;
  action: Action;
  submitLabel: string;
  pendingLabel: string;
  submitDisabled: boolean;
  onDone: () => void;
  children: (state: ActionState) => ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const handled = useRef<number | undefined>(undefined);
  const blocked = useReadOnlyGuard();

  useEffect(() => {
    if (state.status === "success" && state.successKey !== handled.current) {
      handled.current = state.successKey;
      toast.success(state.message ?? "Saved.");
      onDone();
    }
  }, [state, onDone]);

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        // Submit manually so React does not reset the fields after the action returns.
        event.preventDefault();
        if (blocked()) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <DialogHeader className="pr-8">
        <DialogTitle>{title}</DialogTitle>
        {description ? <DialogDescription>{description}</DialogDescription> : null}
      </DialogHeader>

      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

      {children(state)}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" className="h-9">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" className="h-9 min-w-28" disabled={pending || submitDisabled}>
          {pending ? (
            <>
              <Loader2Icon className="animate-spin" /> {pendingLabel}
            </>
          ) : (
            submitLabel
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}
