# IronBridge HQ: hosting runbook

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

## 5. New enquiry alerts (email and WhatsApp)

How it works: a new website enquiry fires a database trigger, which calls the `notify-enquiry`
Edge Function with only the enquiry's id. The function emails the full enquiry and sends a
WhatsApp template with just the name and company, then records what it sent on the enquiry.
A shared secret between the two is generated inside the database; nobody copies it.

Claude does (through the Supabase connector): apply the migration, deploy the function with JWT
verification off, and store its address in the Vault:
`select vault.create_secret('https://<ref>.supabase.co/functions/v1/notify-enquiry', 'enquiry_alert_url');`

Mike does, once, entering every key straight into Supabase → Edge Functions → Secrets (never chat):

**Email (Resend, free up to 3,000 a month)**

1. Sign up at resend.com with the address you want alerts at. Until the IronBridge domain is
   set up, Resend's test sender can only send to that sign-up address, which is all alerts need.
2. API Keys → Create API key, permission "Sending access". Save it as `RESEND_API_KEY`.
3. Later, once the domain is verified in Resend, add `ALERT_EMAIL_FROM`
   (e.g. `IronBridge CRM <crm@yourdomain>`).

**WhatsApp (Meta WhatsApp Cloud API, about 2p per alert)**

1. developers.facebook.com → My Apps → Create app → "Connect with customers through WhatsApp";
   link or create the IronBridge business portfolio.
2. WhatsApp → API Setup: note the **Phone number ID**; add your mobile under "To" and verify
   it with the code WhatsApp sends. The free test number is fine to start; add a dedicated
   business number later (it must not already be on WhatsApp).
3. WhatsApp Manager → Message templates → Create: category **Utility**, name `new_enquiry`,
   language **English (UK)**, body:
   `New website enquiry from {{1}} ({{2}}). Open the IronBridge CRM to read it and reply.`
   Wait for approval (usually minutes).
4. Business settings → Users → System users → Add (admin) → Assign assets: the app, full
   control → Generate token with `whatsapp_business_messaging` (no expiry). Save it as
   `WHATSAPP_TOKEN`, and the phone number ID as `WHATSAPP_PHONE_NUMBER_ID`.
5. Add a payment method in WhatsApp Manager when moving off the test number.

**Then**: set `CRM_URL` to the CRM's Vercel address, and in the CRM go to **Settings** and enter
the alert email and your WhatsApp number. Send a test enquiry from the website. The enquiry
records when each alert went out; a failure shows its HTTP status (`alert_error`).

## 6. Monday progress report

How it works: pg_cron fires at 06:00 and 07:00 UTC on Mondays and calls the `weekly-report`
Edge Function, which goes ahead only when it is 7am in London. It stores the report (Reports in
the CRM) and emails it to the alert email in Settings, if "Email me the progress report" is
ticked. It uses the same `RESEND_API_KEY` and `CRM_URL` secrets as the enquiry alerts.

Claude does (through the Supabase connector): apply the migration, deploy the function with JWT
verification off, and store its address in the Vault:
`select vault.create_secret('https://<ref>.supabase.co/functions/v1/weekly-report', 'weekly_report_url');`

To send one now (for a test), in the SQL editor:
`select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name = 'weekly_report_url'), body := '{"force": true}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'weekly_report_secret')));`

### Rivet's morning digest

Same pattern, weekdays: pg_cron fires at 06:00 and 07:00 UTC Monday to Friday and calls the
`morning-digest` Edge Function, which goes ahead only at 7am in London. It emails today's diary,
follow-ups due, overdue invoices, late tasks and new enquiries to the alert email, if "Email me
Rivet's morning digest" is ticked in Settings. Nothing is stored. Uses `RESEND_API_KEY` and
`CRM_URL`.

Claude does: apply migration 20261214190000_morning_digest, deploy `morning-digest` with JWT
verification off, and store its address:
`select vault.create_secret('https://<ref>.supabase.co/functions/v1/morning-digest', 'morning_digest_url');`

To send one now: as above, with `morning_digest_url`, header `x-digest-secret` and the Vault
secret `morning_digest_secret`.

## 7. Ask Rivet assistant (Claude)

Needs an Anthropic API key. Create it in the Anthropic Console (API keys), set a monthly spend
limit there (Limits), and add it in Vercel as `ANTHROPIC_API_KEY` (Production), then redeploy.
Optional: `ASSISTANT_DAILY_LIMIT` (questions per person per day, default 40). Without a key the
Ask page says the assistant isn't switched on. The `assistant_question` table needs the migration.
Conversations and proposed changes (Confirm / Dismiss) need migration
`20261213180000_assistant_conversation` as well; nothing else to set up.

## 7a. Campaign email

How it works: a campaign is queued by `queue_campaign()` when someone presses Send. The database
calls the `send-campaign` Edge Function straight away and pg_cron calls it every minute while
anything is waiting (`campaign-send` job); it sends through Resend's batch API from the sending
address in Settings. Resend calls the `email-events` Edge Function with deliveries, opens, clicks,
bounces, complaints and inbound replies. Replies go to `r-<token>@<reply domain>`, are kept on the
contact, and are forwarded to "Forward replies to" in Settings. Unsubscribe links point at
`<CRM_URL>/unsubscribe/<token>` (public, no sign-in).

Needs, once (Mike, with Claude giving the steps): the company's own domain verified in Resend for
sending (with open and click tracking switched on for it), a reply subdomain set up in Resend for
receiving, a Resend webhook to the `email-events` function with the events `email.delivered`,
`email.delivery_delayed`, `email.opened`, `email.clicked`, `email.bounced`, `email.complained`,
`email.failed` and `email.received`, and its signing secret saved as the Edge Function secret
`RESEND_WEBHOOK_SECRET`. Then Settings → Campaign email, and tick "switched on".

Claude does (through the Supabase connector, after Mike's go-ahead): apply the migration, deploy
`send-campaign` and `email-events` with JWT verification off, and store the sender's address:
`select vault.create_secret('https://<ref>.supabase.co/functions/v1/send-campaign', 'campaign_send_url');`

## 7b. Client portal

Clients given access (Client view tab of a company → Give portal access) sign in at
`<site>/portal` with their email and a code, then an authenticator app. They are not staff: their
sign-in carries no tenant, so HQ shows them nothing; the portal reads only `public.portal_view()`.

Their sign-in is created by the `portal-invite` Edge Function, which the database calls when access
is given (migration 20261214160000). Once, after that migration:

1. Deploy `supabase/functions/portal-invite` with JWT verification **off**.
2. In the SQL editor:
   `select vault.create_secret('https://<ref>.supabase.co/functions/v1/portal-invite', 'portal_invite_url');`

The shared secret `portal_invite_secret` is created by the migration. Until step 2 is done, new
access shows "Setting up" and the client can't sign in yet. No email is sent: tell the client the
portal address yourself.

## 8. Sample data

`scripts/hosted/sample-data.sql` adds fictional companies, people, engagements, programmes,
diary entries and enquiries (every id starts `5a3b1e`). `scripts/hosted/remove-sample-data.sql`
takes them all out again.

## 9. Before real client data

- Restore test recorded (TPL-11), Supabase, Vercel, GitHub, Resend (sending, tracking and receiving replies), Meta (WhatsApp) and Anthropic in REG-08 Suppliers and REG-02
  Assets, two-factor on all three accounts.
