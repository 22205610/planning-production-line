import { Suspense } from "react";
import { AppShell } from "@/components/app/app-shell";
import { UserMenu } from "@/components/app/user-menu";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Signed-in app. Access control: proxy.ts redirects guests, pages verify the user
 * through the data access layer, and Row Level Security protects every table.
 * Only the user menu reads the session, so it streams in behind <Suspense>.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      base="/app"
      readOnly={false}
      headerRight={
        <Suspense fallback={<Skeleton className="h-8 w-28 rounded-lg" />}>
          <UserMenu />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
