import type { Metadata } from "next";
import Link from "next/link";
import { PlayIcon } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: { default: "Demo", template: "%s · LinePlan demo" },
  description: "Explore LinePlan with a sample office-furniture factory. No account needed.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      base="/demo"
      readOnly
      banner={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-brand/25 bg-brand-soft px-4 py-2.5 text-[13px] sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 font-medium">
            <PlayIcon className="size-4 text-brand" /> Demo factory
          </span>
          <span className="text-muted-foreground">
            Sample data for an office-furniture maker. Explore every page; changes are not saved.
          </span>
          <Link href="/register" className="ml-auto font-medium text-primary underline-offset-4 hover:underline">
            Create your own workspace →
          </Link>
        </div>
      }
      headerRight={
        <>
          <Button asChild variant="ghost" className="hidden h-9 sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild className="h-9 px-3.5">
            <Link href="/register">Create free account</Link>
          </Button>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
