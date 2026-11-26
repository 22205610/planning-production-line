import type { Metadata } from "next";
import { AuthHeader } from "../auth-header";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeader
        title="Choose a new password"
        description="Pick a password you have not used here before. You will stay signed in after saving."
      />
      <ResetForm />
    </>
  );
}
