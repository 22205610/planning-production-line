import type { z } from "zod";

/** What every form Server Action returns to its form. */
export type ActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** Increments on each success so forms can react (close dialog, reset). */
  successKey?: number;
};

export const IDLE: ActionState = { status: "idle" };

export function fieldErrorsFrom(error: z.ZodError): Partial<Record<string, string>> {
  const result: Partial<Record<string, string>> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

export function validationFailed(error: z.ZodError): ActionState {
  return { status: "error", message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(error) };
}

export function ok(message: string): ActionState {
  return { status: "success", message, successKey: Date.now() };
}

type PostgrestLikeError = { code?: string; message: string; details?: string | null };

/**
 * Turns a database error into a message a planner can act on.
 * `labels` maps unique-constraint hints to friendly wording.
 */
export function dbErrorMessage(error: PostgrestLikeError, labels: { unique?: string; inUse?: string } = {}): string {
  switch (error.code) {
    case "23505":
      return labels.unique ?? "That entry already exists.";
    case "23503":
      return labels.inUse ?? "This record is still used elsewhere, or refers to something that no longer exists.";
    case "23514":
      // Our own trigger messages are written for users; constraint names are not.
      return error.message.startsWith("new row") || error.message.includes("violates check constraint")
        ? "One of the values is outside the allowed range."
        : error.message;
    case "42501":
      return "You do not have permission to change this record. Sign in again and retry.";
    case "PGRST116":
      return "That record no longer exists. Refresh the page.";
    default:
      return "The change could not be saved. Try again in a moment.";
  }
}

export function formText(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}
