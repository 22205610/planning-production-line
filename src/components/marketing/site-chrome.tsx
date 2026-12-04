import Link from "next/link";
import { PlayIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";

export function SiteHeader({ sections = true }: { sections?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/85 backdrop-blur supports-[backdrop-filter]:bg-card/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="group/logo -mx-1.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-muted" aria-label="LinePlan home">
          <Logo />
        </Link>
        {sections ? (
          <nav aria-label="Sections" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <Link href="/#features" className="hover:text-foreground">Features</Link>
            <Link href="/#how-it-works" className="hover:text-foreground">How it works</Link>
            <Link href="/#methods" className="hover:text-foreground">Methods</Link>
          </nav>
        ) : null}
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <Button asChild variant="ghost" className="hidden h-9 md:inline-flex">
            <Link href="/demo">
              <PlayIcon /> Try the demo
            </Link>
          </Button>
          <Button asChild variant="ghost" className="hidden h-9 sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild className="h-9 px-3.5">
            <Link href="/register">Create account</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo subtitle />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/demo" className="hover:text-foreground">Demo</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/login" className="hover:text-foreground">Sign in</Link>
          <span>© 2026 LinePlan</span>
        </nav>
      </div>
    </footer>
  );
}
