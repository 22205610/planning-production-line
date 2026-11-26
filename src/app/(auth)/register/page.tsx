import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeader } from "../auth-header";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeader
        title="Create your account"
        description="Set up a private workspace for your products, plans and shop-floor data."
      />
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
