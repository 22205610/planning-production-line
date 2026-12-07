"use client";

import Link from "next/link";
import { MailCheckIcon } from "lucide-react";
import { useActionState, useState } from "react";
import { signUp, type FormState } from "../actions";
import { Captcha, TURNSTILE_SITE_KEY } from "@/components/forms/captcha";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { PasswordRules } from "@/components/forms/password-rules";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const initial: FormState = { status: "idle" };

export function RegisterForm() {
  const [state, action] = useActionState(signUp, initial);
  const [captcha, setCaptcha] = useState("");
  const [password, setPassword] = useState("");
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div className="grid gap-5">
        <div className="grid size-12 place-items-center rounded-full bg-success-soft text-success">
          <MailCheckIcon className="size-6" />
        </div>
        <div className="grid gap-1.5">
          <h2 className="text-lg font-semibold">Check your email</h2>
          <p className="text-sm text-muted-foreground">{state.message}</p>
        </div>
        <FormMessage tone="info">
          No email after a few minutes? Check your spam folder, or register again with the same address.
        </FormMessage>
        <Button asChild variant="outline" size="lg" className="h-10">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const describedBy = (key: string) => (errors[key] ? `${key}-error` : undefined);

  return (
    <form action={action} className="grid gap-5" noValidate>
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="fullName" label="Full name" error={errors.fullName}>
          <Input
            id="fullName"
            name="fullName"
            autoComplete="name"
            placeholder="Ayşe Demir"
            defaultValue={state.values?.fullName}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={describedBy("fullName")}
            className="h-10 bg-card"
            autoFocus
            required
          />
        </Field>
        <Field id="company" label="Company" optional error={errors.company}>
          <Input
            id="company"
            name="company"
            autoComplete="organization"
            placeholder="Demir Furniture"
            defaultValue={state.values?.company}
            aria-invalid={Boolean(errors.company)}
            aria-describedby={describedBy("company")}
            className="h-10 bg-card"
          />
        </Field>
      </div>

      <Field id="email" label="Work email" error={errors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@company.com"
          defaultValue={state.values?.email}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={describedBy("email")}
          className="h-10 bg-card"
          required
        />
      </Field>

      <Field
        id="password"
        label="Password"
        error={errors.password}
        hint={<PasswordRules value={password} />}
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "password-error" : "password-hint"}
          className="h-10 bg-card"
          required
        />
      </Field>

      <Field id="confirmPassword" label="Confirm password" error={errors.confirmPassword}>
        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={describedBy("confirmPassword")}
          className="h-10 bg-card"
          required
        />
      </Field>

      <Captcha onToken={setCaptcha} resetKey={state} />
      <SubmitButton pendingText="Creating account…" disabled={Boolean(TURNSTILE_SITE_KEY) && !captcha}>Create account</SubmitButton>

      <p className="text-center text-xs text-muted-foreground">
        Your data stays private to your account. Nobody else can see your products, plans or orders. See the{" "}
        <Link href="/privacy" className="underline underline-offset-2">privacy notice</Link>.
      </p>
    </form>
  );
}
