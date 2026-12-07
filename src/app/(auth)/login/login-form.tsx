"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { signIn, type FormState } from "../actions";
import { Captcha, TURNSTILE_SITE_KEY } from "@/components/forms/captcha";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";

const initial: FormState = { status: "idle" };

export function LoginForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(signIn, initial);
  const [captcha, setCaptcha] = useState("");
  const linkError = params.get("error") === "link";
  const passwordUpdated = params.get("password") === "updated";

  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="next" value={params.get("next") ?? ""} />

      {state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : linkError ? (
        <FormMessage tone="error">
          That link is invalid or has expired. Links work once and expire after one hour.{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-2">
            Request a new link
          </Link>
          .
        </FormMessage>
      ) : passwordUpdated ? (
        <FormMessage tone="success">Password updated. Sign in with your new password.</FormMessage>
      ) : null}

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

      <Field
        id="password"
        label="Password"
        error={state.fieldErrors?.password}
        action={
          <Link
            href="/forgot-password"
            className="text-[13px] font-medium text-primary underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={state.fieldErrors?.password ? "password-error" : undefined}
          className="h-10 bg-card"
          required
        />
      </Field>

      <Captcha onToken={setCaptcha} resetKey={state} />
      <SubmitButton pendingText="Signing in…" disabled={Boolean(TURNSTILE_SITE_KEY) && !captcha}>Sign in</SubmitButton>
    </form>
  );
}
