# CLAUDE.md: IronBridge HQ

You are building **IronBridge HQ** (formerly IronBridge CRM), the internal operations platform for
**IronBridge Applied Solutions**: modules for CRM, Delivery, Books and Marketing (see `lib/nav.ts`)
sharing companies, contacts and the diary. The product owner is Mike
Twist. He is not a developer, so explain decisions in plain English and keep him in control of
direction. The foundations are adapted from his earlier Project Vystra (repo `vystraiq`).

## Read first

- `docs/01-SPECIFICATION.md`: scope, slices and what's next
- `docs/02-SECURITY.md`: **the definition of done**, mapped to the IMS (ISO 27001, 42001, 9001, Cyber Essentials)
- `docs/HOSTING-RUNBOOK.md`: Supabase and Vercel set-up, and what to do after each merge

## Stack

Next.js (App Router, server components and server actions) · Supabase (Postgres, Auth) in London ·
Tailwind CSS · Zod · Vitest · pgTAP · Vercel. Single app at the repo root; pnpm.

## Hard rules

1. **Tenant isolation.** Every table has `tenant_id`, row-level security via `app.apply_spine_rules`,
   and tenant-scoped composite foreign keys. Add a pgTAP test for every new table.
2. **Roles in the database.** Writes need `app.can_write()` (admin or member); viewers only read.
   Module-owned tables use `app.can_write('<module>')` / `app.can_read('<module>')` via
   `app.apply_module_rules` (migration 20261214120000). The app hides buttons, but the database is the gate.
3. **Audit everything.** Writes go through the signed-in user's Supabase client so the
   `write_audit` trigger records them. Never use the service-role key in the app (lint and a
   runtime guard refuse it).
4. **Two-factor sign-in.** `app.tenant_id()` returns nothing until the session is `aal2`.
5. **Untrusted input.** Validate every form with Zod (`lib/schemas.ts`); the database has matching
   checks. Website enquiries arrive only through `public.submit_enquiry()`.
6. **No real personal data** in seeds, tests or logs. Use fictional `example` data.
7. **Secrets** only in environment variables. Never commit `.env*` files.
8. **UK English**, UK time (`lib/time.ts`; store UTC), pounds sterling.
9. **Brand:** the logo files in `public/brand` (light and dark artworks) are exactly as supplied; never redraw, recolour or
   shrink below 240 px. Montserrat for text. Colours in `app/globals.css` (light and dark); use the colour tokens, never hex, so dark mode works.

## Workflow for every change

1. Plan in plain English for Mike. 2. Tests first where it matters (schemas, time, RLS).
2. Build in small commits. 4. `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`,
   and `pnpm test:db` when the database changed (needs `supabase start`). 5. Regenerate types with
   `supabase gen types typescript --local > lib/database.types.ts` after a migration.
3. Summarise for Mike: what changed, how to try it, what's next.

## Commands

- `supabase start` then `pnpm env:local` (writes `.env.local`), then `pnpm dev`
- Local sign-in: `dev.admin@example.com`; the email code is in the local mailbox at
  http://127.0.0.1:54324, then set up any authenticator app.
- `supabase db reset` rebuilds the local database with `supabase/seed.sql` (re-run `pnpm env:local`)
