# LinePlan — Planning of Production Lines

A web application for production planning: demand forecasting, lot sizing (L4L, EOQ, FPR,
Silver-Meal, Wagner-Whitin), MRP explosion, capacity requirements planning (CRP) and
shop-floor tracking.
Capstone project, Cyprus International University.

The full plan, formulas and conventions are in [PLAN.md](PLAN.md).

## Features

| Area | What it does |
|---|---|
| Master data | Products, multi-level bill of materials, work stations and routings, weekly demand with Excel/CSV import |
| Forecasting | Weighted moving average + trend, exponential smoothing, Holt, Holt-Winters; tested on held-out weeks; automatic selection |
| Production schedule | Lot-for-Lot, EOQ, Fixed Period Requirements, Silver-Meal, Wagner-Whitin with full MRP records |
| MRP explosion | Multi-level, low-level-code order, lead-time offsets, past-due detection |
| Capacity (CRP) | Load vs capacity per work station and week, with planned scrap |
| Cost analysis | Setup, holding and production cost of every method; cheapest per product |
| Shop floor | Production orders from the plan, batches, progress, finish dates, inventory ledger, reservations, quality (FPY, scrap, rework) |
| AI Insights (free) | Auto-forecast, anomaly detection, safety stock for a service level, Monte Carlo stockout risk, capacity levelling, ranked advice |

Every result page has a **How this was calculated** panel with the formula and the real numbers.

## Tests

```bash
npm test          # 81 unit and property tests of the planning engine
npm run typecheck
npm run lint
```

Tests include hand-worked examples, a Wagner-Whitin check against brute force on random cases,
inventory-balance properties on random plans, and an end-to-end run on the sample factory.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Radix), lucide icons, IBM Plex fonts |
| Database and auth | Supabase (PostgreSQL, Auth, Row Level Security) |
| Hosting | Vercel (app) and Supabase (database) |

## Run it locally

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev                  # http://localhost:3000
```

Other scripts: `npm run build` (production build), `npm run start` (serve the build),
`npm run lint`.

## Set up the database (once per Supabase project)

1. Supabase Dashboard → **SQL Editor** → **New query**.
2. Paste the contents of `supabase/migrations/20261126000000_initial_schema.sql` and click **Run**.
3. Supabase Dashboard → **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (later: the production domain)
   - **Redirect URLs:** add `http://localhost:3000/**` (later also `https://<your-domain>/**`)

The schema is tested with `supabase/tests` (see the README there): user isolation,
BOM cycle protection, the scrap-allowance formula and data consistency checks.

## Project structure

```
src/
  app/
    page.tsx                 Landing page
    (auth)/                  Sign in, register, forgot / reset password + server actions
    auth/callback, confirm   Handlers for links in Supabase emails
    app/                     The signed-in application (dashboard and modules)
  components/                UI components (app shell, forms, brand, shadcn/ui)
  config/navigation.ts       Modules and sidebar navigation
  lib/
    auth/                    Data access layer (current user) and redirect safety
    supabase/                Supabase clients for browser, server and proxy
    validation/              zod schemas for form input
  proxy.ts                   Session refresh and route protection
supabase/
  migrations/                Database schema (tables, constraints, RLS policies)
  tests/                     Database tests
```

## Security

- Every table has Row Level Security: users can only read and change their own rows.
- Child rows use composite foreign keys, so they cannot reference another user's data.
- Anonymous visitors have no database access.
- Secret keys never go in the browser or in git (`.env.local` is ignored).
