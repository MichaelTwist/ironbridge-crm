# IronBridge CRM: hosting runbook

Supabase project **ironbridge-crm** (ref `zujakfovkqydvdbrduzz`, London eu-west-2, Pro org).
Already done (10 Dec 2026): migrations up to `20261210120400` applied, tenant "IronBridge Applied
Solutions" (slug `ironbridge`) created, website enquiries routed to it.

## 1. Supabase settings (dashboard, once)

1. **Authentication → Sign In / Providers:** Email on; "Allow new users to sign up" **off**;
   "Confirm email" on.
2. **Authentication → Multi-Factor:** TOTP (authenticator app) enabled.
3. **Authentication → Emails → Templates → Magic link:** paste `supabase/templates/magic-link.html`
   (it sends the link to `/auth/confirm` and shows the 6-digit code).
4. **Authentication → URL configuration:** Site URL = the Vercel address (step 2.4);
   add it to Redirect URLs.
5. **Sessions:** access token (JWT) expiry 900 seconds.
6. **Email sending:** Supabase's built-in email only reaches members of the Supabase organisation
   and is rate-limited. Fine for Mike alone; set up custom SMTP (Google Workspace) before adding
   associates.
7. **SQL editor:** run `scripts/hosted/sign-in-secret.sql` once. It shows a key ONCE: put it in
   Vercel as `SIGN_IN_RATE_KEY` (Sensitive) and in the password manager. Without it sign-in says
   "busy".

## 2. Vercel (once)

1. Add New → Project → import `MichaelTwist/ironbridge-crm`. Framework Next.js, root directory `/`.
2. Environment variables (Production):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://zujakfovkqydvdbrduzz.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the publishable key (Supabase → Project Settings → API Keys)
   - `SIGN_IN_RATE_KEY` = from step 1.7 (mark Sensitive)
     Never add the secret or service-role key; the app refuses to start if one is present.
3. Settings → Deployment Protection: Vercel Authentication on for previews.
4. Deploy, note the address, and put it in Supabase (step 1.4). Redeploy after any
   environment-variable change.

## 3. Adding a person

1. Supabase → Authentication → Users → Add user → Create new user: their email, any long
   random password (never used), "Auto confirm" on.
2. SQL editor: `scripts/hosted/add-user.sql` with their email, name and role.
3. They sign in at the CRM address with the emailed code, then set up an authenticator app.

## 4. After each merged pull request

- Vercel deploys `main` automatically.
- If the PR added a migration, apply it before or straight after the merge (Claude can do this
  through the Supabase connector, or `supabase db push` from a checkout). Check the version list
  in `supabase_migrations.schema_migrations` matches `supabase/migrations`.

## 5. Before real client data

- Restore test recorded (TPL-11), Supabase, Vercel and GitHub in REG-08 Suppliers and REG-02
  Assets, two-factor on all three accounts.
