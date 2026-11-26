import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What LinePlan stores about you, why, who can see it, and how to delete it.",
};

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "who",
    title: "Who is responsible",
    body: (
      <p>
        LinePlan is run by its development team, who decide how the data described here is used (the &ldquo;controller&rdquo; under
        the EU General Data Protection Regulation, GDPR). For any privacy question or request, email{" "}
        <a href={`mailto:${SITE.contactEmail}`} className="font-medium text-foreground underline underline-offset-2">
          {SITE.contactEmail}
        </a>
        .
      </p>
    ),
  },
  {
    id: "what",
    title: "What we store",
    body: (
      <ul className="grid gap-2">
        <li>
          <strong className="text-foreground">Account details:</strong> your email address, your name and, if you enter it, your company.
          Your password is stored only as a secure hash by our authentication provider; nobody can read it.
        </li>
        <li>
          <strong className="text-foreground">Workspace data:</strong> the products, bills of materials, work stations, demand, orders,
          inventory and quality records you enter or import.
        </li>
        <li>
          <strong className="text-foreground">Sign-in cookies:</strong> small cookies that keep you signed in. Your light or dark theme choice
          is saved in your own browser.
        </li>
      </ul>
    ),
  },
  {
    id: "not",
    title: "What we do not do",
    body: (
      <p>
        No advertising, no tracking or analytics cookies, no selling or sharing of your data for marketing, and no automated
        decisions about you. The demo works without an account and stores nothing.
      </p>
    ),
  },
  {
    id: "why",
    title: "Why we use it",
    body: (
      <p>
        Only to provide the service you signed up for: signing you in, keeping your workspace, and sending account emails
        (confirming your address, resetting your password). The legal basis is the performance of our agreement with you
        (GDPR Article 6(1)(b)) and, for keeping the service secure, our legitimate interest (Article 6(1)(f)).
      </p>
    ),
  },
  {
    id: "who-sees",
    title: "Who can see your data",
    body: (
      <>
        <p>
          Only you. Every table in the database enforces row-level security, so one account can never read or change another
          account&apos;s data. We use three service providers, which process data only on our behalf and under their own data protection terms:
        </p>
        <ul className="grid gap-2">
          <li>
            <strong className="text-foreground">Supabase</strong> stores the database and handles sign-in, in the European Union.
          </li>
          <li>
            <strong className="text-foreground">Vercel</strong> hosts the website; the server code runs in Frankfurt, Germany.
          </li>
          <li>
            <strong className="text-foreground">Brevo</strong> sends account emails to your address.
          </li>
        </ul>
        <p>The people who run LinePlan access the database only to maintain the service or when you ask for help.</p>
      </>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <p>
        As long as your account exists. In <strong className="text-foreground">Settings</strong> you can clear all workspace data at
        any time, or delete your account, which removes your account and all of its data immediately. Copies may remain in
        our providers&apos; backups for a short period before they are overwritten.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>
          You can ask to see, correct, export or delete your data, or object to how it is used. Most of this you can do
          yourself in the app; for anything else, email{" "}
          <a href={`mailto:${SITE.contactEmail}`} className="font-medium text-foreground underline underline-offset-2">
            {SITE.contactEmail}
          </a>{" "}
          and we will reply within one month.
        </p>
        <p>
          You also have the right to complain to a data protection authority. In Cyprus this is the Commissioner for Personal
          Data Protection.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader sections={false} />
      <main className="flex-1">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-16">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-24 grid gap-1 text-sm">
              <p className="mb-2 text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">On this page</p>
              {SECTIONS.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  {s.title}
                </a>
              ))}
            </nav>
          </aside>
          <article className="grid max-w-[68ch] gap-8">
            <header className="grid gap-3">
              <p className="text-xs font-semibold tracking-[0.12em] text-brand uppercase">Privacy notice</p>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your data stays yours</h1>
              <p className="text-lg text-muted-foreground">
                What LinePlan stores, why, who can see it, and how to delete it. Last updated {SITE.privacyUpdated}.
              </p>
            </header>
            {SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="grid scroll-mt-24 gap-3 border-t border-border pt-6 leading-relaxed text-muted-foreground">
                <h2 className="text-lg font-semibold text-foreground">{s.title}</h2>
                {s.body}
              </section>
            ))}
            <p className="border-t border-border pt-6 text-sm text-muted-foreground">
              Questions? Email {SITE.contactEmail}, or go back to the{" "}
              <Link href="/" className="underline underline-offset-2">
                home page
              </Link>
              .
            </p>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
