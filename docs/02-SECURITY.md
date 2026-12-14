# IronBridge CRM: security and data protection (definition of done)

Every pull request meets this list. References are to the IronBridge IMS (POL/PRO documents in
`04 Compliance (IMS)`) and ISO/IEC 27001:2022 Annex A.

## 1. What we protect

Contact details of clients and prospects (personal data), engagement information (client
confidential) and the audit trail.

## 2. Access control (A.5.15–5.18, A.8.2, A.8.5; POL-05)

- No public sign-up; people are invited and given a role by an admin (runbook §3).
- Two-factor sign-in is required: the database returns no tenant until the session is `aal2`.
- Roles: admin, member, viewer. Enforced in row-level security, not just the app.
- Access per module (CRM, Delivery, Books, Marketing): none, view, edit or manage, held in the
  append-only `module_access` table and set on Settings > Users and access. A level can lower what
  the role allows, never raise it; with no row the role decides. Quotes and orders need CRM,
  invoices and expenses Books. Companies, contacts, diary and notes are shared.
- Sign-in attempt limits: 5 codes per email, 5 authenticator codes per user (escalating lock),
  per-IP limits; keys are HMACs, so the database never stores emails or IPs for this.
- Sessions: 15-minute access tokens, refresh rotation, HTTP-only secure cookies.

## 3. Isolation and integrity (A.8.3, A.8.15, A.8.16)

- Row-level security on and forced on every table; tenant-scoped composite foreign keys.
- `audit_event` is append-only and written only by triggers: who, what, before and after.
- Role grants and revokes are append-only; an admin can't revoke their own admin role.
- The app holds only the publishable key and refuses to start if a secret key is present.
- The one exception to "no service role" is the `notify-enquiry` Edge Function, which runs on
  Supabase's servers, is reachable only with a secret generated inside the database, reads one
  enquiry and the alert settings, and writes only through `record_enquiry_alert()`.
- The `weekly-report` Edge Function is the second exception. pg_cron calls it on Mondays with
  a second database-generated secret. It reads one tenant at a time (every query filtered by
  `tenant_id`) and writes only through `record_weekly_report()` and
  `record_weekly_report_email()`. Stored reports are read-only for signed-in users.
- Campaign email adds two more Edge Functions. `send-campaign` is called by the database with a
  third database-generated secret and reads and writes only through `claim_campaign_messages()`
  and `record_campaign_sends()`. `email-events` accepts only webhooks signed with Resend's signing
  secret (`RESEND_WEBHOOK_SECRET`, checked before anything is read) and writes only through
  `record_email_event()`, `record_email_reply()` and `record_reply_forward()`. The send log,
  events and replies are read-only for signed-in users; a sent campaign can't be changed.
- The public unsubscribe page and one-click address call `unsubscribe_email()` with a random
  48-character token; it reveals nothing and only ever opts a person out.
- The Ask assistant has no service role and no write tools. Each tool runs a query through the
  asking person's own Supabase session, so row-level security decides what it can see.

## 4. Application security (A.8.25–8.29; POL-08)

- Strict Content Security Policy with per-request nonces; HSTS, no framing, no sniffing,
  `noindex`.
- All input validated with Zod and again by database checks; search terms escaped.
- The website form reaches the database only through `submit_enquiry()` (validation,
  honeypot, 3 per email per hour); anonymous users can't read anything.
- CI: format, lint, types, unit tests, build, dependency audit, database tests, secret scan.
  Actions pinned to commit SHAs; Dependabot weekly.

## 5. Data protection (UK GDPR; POL-06)

- Data stays in Supabase London (eu-west-2). Vercel serves the app; see REG-08 Suppliers.
- Each contact records the lawful basis and a note; "do not contact" is shown everywhere the
  contact appears.
- Enquiry alerts: the email carries the enquiry; the WhatsApp alert carries only the name and
  company (data minimisation). The alert number is visible to admins only. Resend and Meta are
  processors to record in REG-08.
- Campaign email (PECR and UK GDPR): every email has an unsubscribe link and the one-click
  unsubscribe header; an unsubscribe or a spam complaint stops all campaign email to that contact,
  and only an admin can clear it. "Do not contact", bounced and archived contacts are never
  emailed; a campaign can be limited to contacts whose lawful basis is consent (for sole traders
  and personal addresses). The footer carries the company details. Open tracking uses a pixel and
  is a guide only. Resend is a processor (sending, tracking and receiving replies).
- Not yet built: subject access export and erasure (spec "Next" 7). Until then, handle requests
  by hand and log them.

## 5a. AI (ISO/IEC 42001; POL-10, AI impact assessment REC-AIA-2026-01)

- Use: Ask Rivet is a conversation with the assistant about CRM records. For admins and members it can
  also propose moving or cancelling diary entries and draft emails to contacts. It never makes a
  change itself: a proposal is a card, and the diary changes only when the person who asked
  presses Confirm. Emails are drafts the person opens in their own email app and sends
  themselves; the CRM sends nothing. Viewers get the read-only assistant (no proposal tools).
  Impact assessment: `docs/AIA-ASK.md` (REC-AIA-2026-01), to file in the IMS records.
- Human in control: the one-line summary on each card is written by the CRM from the database
  values, not by the model. Confirm runs `public.assistant_apply()` as the person (security
  invoker), so their role and row-level security decide, and the change is audited as theirs.
  Confirm refuses if the entry has changed since the proposal, if the proposal is over a day old,
  or if it is someone else's (not even an admin can confirm another person's proposal).
- Emails: the address comes from the contact record, never from the model; no draft for anyone
  marked do not contact, archived or without a valid address; the mailto link refuses any address
  that could add recipients or headers.
- Model: Claude (`claude-opus-5-5`) through the Anthropic API, called only from the server
  (`lib/assistant`). The key is `ANTHROPIC_API_KEY` in Vercel; a monthly spend limit is set in the
  Anthropic Console, and `ASSISTANT_DAILY_LIMIT` (default 40) caps questions per person per day.
  A conversation is capped at 30 questions, and only the last 12 are sent with a new one.
- Data sent: the conversation so far (questions, answers, and what happened to earlier
  proposals) and the records the tools return (names, contact details, notes, diary and
  engagement details). Anthropic is a processor to record in REG-08; API data is not used for
  training. Do-not-contact and lawful basis are passed through so answers respect them.
- Untrusted content: record text (notes, enquiry messages) is treated as data, not instructions;
  links in an answer are kept only if they point to a CRM record the tools returned in this
  conversation. A record that tries to instruct the assistant could at most cause a proposal,
  which a person still has to read and confirm.
- Transparency: every answer is labelled as AI-generated with "How it found this" (the tools and
  searches used). Every conversation, question, answer, outcome, tool call, model and token count
  is kept in `assistant_conversation` and `assistant_question` (append-only), and every proposal,
  draft and decision (who, when) in `assistant_action` (never deleted; a proposal can't be
  edited, only confirmed or dismissed). People see their own, admins see all; all audited.
- If the safety filter declines, the request falls back to another Claude model server-side;
  a refusal or error is recorded and shown plainly, and its proposals are dropped.
- Review: check a sample of answers and of confirmed and dismissed proposals each quarter in the
  management review (MR). Any further ability (for example drafting marketing copy, or changing
  records other than the diary) needs its own impact assessment first.

## 6. Resilience (A.8.13; POL-09)

- Supabase Pro daily backups. Record a restore test (TPL-11, REC-BRT) before real client data
  goes in.

## 7. Review checklist for every pull request

1. New table? `apply_spine_rules`, tenant-scoped foreign keys, pgTAP test, types regenerated.
2. New write path? Through the user's client (audited), Zod schema, role check.
3. Nothing personal in logs, seeds or error messages.
4. No new dependency without a reason; licence and audit clean.
5. Screens work on a phone and with a keyboard; labels on every field.
