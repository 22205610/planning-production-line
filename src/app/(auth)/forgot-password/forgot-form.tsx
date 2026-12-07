"use client";

import Link from "next/link";
import { MailIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { requestPasswordReset, type FormState } from "../actions";
import { Captcha, TURNSTILE_SITE_KEY } from "@/components/forms/captcha";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const initial: FormState = { status: "idle" };

export function ForgotForm() {
  const [state, action] = useActionState(requestPasswordReset, initial);
  const [captcha, setCaptcha] = useState("");

  if (state.status === "success") {
    return (
      <div className="grid gap-5">
        <div className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
          <MailIcon className="size-6" />
        </div>
        <p className="text-sm text-muted-foreground">{state.message}</p>
        <Button asChild variant="outline" size="lg" className="h-10">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Field id="email" label="Email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@company.com"
          defaultValue={state.values?.email}
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
          className="h-10 bg-card"
          autoFocus
          required
        />
      </Field>
      <Captcha onToken={setCaptcha} resetKey={state} />
      <SubmitButton pendingText="Sending link…" disabled={Boolean(TURNSTILE_SITE_KEY) && !captcha}>Send reset link</SubmitButton>
    </form>
  );
}
