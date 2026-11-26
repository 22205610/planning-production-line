"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, use, type ComponentProps } from "react";
import { toast } from "sonner";

/**
 * Where the app is running: the signed-in workspace (/app) or the public,
 * read-only demo (/demo). Components use it to keep links inside the current
 * area and to stop the demo from trying to save anything.
 */
type Workspace = { base: "/app" | "/demo"; readOnly: boolean };

const WorkspaceContext = createContext<Workspace>({ base: "/app", readOnly: false });

export function WorkspaceProvider({ base, readOnly, children }: Workspace & { children: React.ReactNode }) {
  return <WorkspaceContext value={{ base, readOnly }}>{children}</WorkspaceContext>;
}

export function useWorkspace(): Workspace {
  return use(WorkspaceContext);
}

/** Rewrites "/app/…" links to the current area ("/demo/…" in the demo). */
export function useAppHref() {
  const { base } = useWorkspace();
  return (href: string) => (href === "/app" || href.startsWith("/app/") ? base + href.slice(4) : href);
}

export function AppLink({ href, ...props }: ComponentProps<typeof Link>) {
  const toHref = useAppHref();
  return <Link href={typeof href === "string" ? toHref(href) : href} {...props} />;
}

/** Returns a guard for save actions: in the demo it explains and returns true (blocked). */
export function useReadOnlyGuard() {
  const { readOnly } = useWorkspace();
  const router = useRouter();
  return () => {
    if (!readOnly) return false;
    toast.info("This is the demo, so changes are not saved.", {
      description: "Create a free account to build your own private workspace.",
      action: { label: "Create account", onClick: () => router.push("/register") },
    });
    return true;
  };
}
