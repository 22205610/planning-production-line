"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

/** Shows a confirmation after a password reset, then removes the flag from the URL. */
export function PasswordUpdatedToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const updated = params.get("password") === "updated";

  useEffect(() => {
    if (!updated) return;
    toast.success("Password updated", { description: "Use your new password next time you sign in." });
    router.replace(pathname);
  }, [updated, router, pathname]);

  return null;
}
