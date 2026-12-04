import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/app/mobile-nav";
import { SidebarNav } from "@/components/app/sidebar-nav";
import { WorkspaceProvider } from "@/components/app/workspace";
import { ThemeToggle } from "@/components/theme/theme-toggle";

/**
 * Sidebar + header frame shared by the signed-in app (/app) and the public demo (/demo).
 * Static parts prerender; anything that reads the session is passed in behind <Suspense>.
 */
export function AppShell({
  base,
  readOnly,
  headerRight,
  banner,
  children,
}: {
  base: "/app" | "/demo";
  readOnly: boolean;
  headerRight?: ReactNode;
  banner?: ReactNode;
  children: ReactNode;
}) {
  return (
    <WorkspaceProvider base={base} readOnly={readOnly}>
      <div className="flex min-h-dvh">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
          <div className="flex h-14 shrink-0 items-center px-4">
            <Link
              href={base}
              title="Go to dashboard"
              className="group/logo -mx-1.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring"
            >
              <Logo tone="inverted" />
            </Link>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pt-2 pb-6">
            <SidebarNav />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
          {banner}
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6 lg:px-8">
            <MobileNav />
            <Link href={base} title="Go to dashboard" className="group/logo rounded-lg px-1 py-0.5 transition-colors hover:bg-muted lg:hidden">
              <Logo />
            </Link>
            <div className="ml-auto flex items-center gap-1.5">
              <ThemeToggle />
              {headerRight}
            </div>
          </header>
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto w-full max-w-7xl">{children}</div>
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  );
}
