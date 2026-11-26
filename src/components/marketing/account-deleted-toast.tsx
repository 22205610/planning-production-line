"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

export function AccountDeletedToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const deleted = params.get("account") === "deleted";
  useEffect(() => {
    if (!deleted) return;
    toast.success("Your account and all of its data were deleted.");
    router.replace(pathname);
  }, [deleted, router, pathname]);
  return null;
}
