"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/redirect";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** Values echoed back so the form keeps what the user typed (never passwords). */
  values?: Partial<Record<string, string>>;
};

function firstErrors(error: z.ZodError): Partial<Record<string, string>> {
  const result: Partial<Record<string, string>> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

/** Cloudflare Turnstile token from the form; undefined when CAPTCHA is not set up. */
function captchaToken(formData: FormData): string | undefined {
  const token = formData.get("captchaToken");
  return typeof token === "string" && token ? token : undefined;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Turns Supabase auth errors into messages a planner can act on. */
function friendlyAuthError(code: string | undefined, message: string): string {
  switch (code) {
    case "invalid_credentials":
      return "The email or password is incorrect.";
    case "email_not_confirmed":
      return "Confirm your email first. Open the link we sent to your inbox, then sign in.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Sign in instead, or reset your password.";
    case "weak_password":
      return "Choose a stronger password: at least 8 characters with letters and numbers.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
    case "captcha_failed":
      return "The human check did not pass or has expired. Complete it again, then retry.";
    case "same_password":
      return "Your new password must be different from the old one.";
    default:
      return message || "Something went wrong. Try again in a moment.";
  }
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse({ email: values.email, password: text(formData, "password") });
  if (!parsed.success) {
    return { status: "error", fieldErrors: firstErrors(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    ...parsed.data,
    options: { captchaToken: captchaToken(formData) },
  });
  if (error) {
    return { status: "error", message: friendlyAuthError(error.code, error.message), values };
  }

  redirect(safeNextPath(text(formData, "next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    fullName: text(formData, "fullName"),
    company: text(formData, "company"),
    email: text(formData, "email"),
  };
  const parsed = registerSchema.safeParse({
    ...values,
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: firstErrors(parsed.error), values };
  }

  const { fullName, company, email, password } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, company: company || null },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/app`,
      captchaToken: captchaToken(formData),
    },
  });
  if (error) {
    return { status: "error", message: friendlyAuthError(error.code, error.message), values };
  }

  // Email confirmation turned off in Supabase: the user is signed in already.
  if (data.session) redirect("/app");

  return {
    status: "success",
    message: `We sent a confirmation link to ${email}. Open it to activate your account, then sign in.`,
    values,
  };
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: firstErrors(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
    captchaToken: captchaToken(formData),
  });

  // Only rate limits are reported. Other outcomes get the same message,
  // so the form never reveals whether an email address has an account.
  if (error && (error.code === "over_email_send_rate_limit" || error.status === 429 || error.code === "captcha_failed")) {
    return { status: "error", message: friendlyAuthError(error.code, error.message), values };
  }

  return {
    status: "success",
    message: `If an account exists for ${parsed.data.email}, a reset link is on its way. The link works once and expires after one hour.`,
    values,
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: firstErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return {
      status: "error",
      message: "Your reset link has expired or was already used. Request a new one.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "error", message: friendlyAuthError(error.code, error.message) };
  }

  redirect("/app?password=updated");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
