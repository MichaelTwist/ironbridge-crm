-- Local development seed. FICTIONAL data only: never put real client or contact details here
-- (CLAUDE.md hard rule 6). Runs after migrations on `supabase db reset`, as postgres (no JWT).
begin;

-- Sign-in for local development: dev.admin@example.com (email code from the local mailbox at
-- http://127.0.0.1:54324, then set up an authenticator app).
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at) values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dev.admin@example.com', now(), '{"provider":"email","providers":["email"],"tenant_id":"10000000-0000-4000-8000-000000000000"}'::jsonb, '{}'::jsonb, '', '', '', '', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dev.viewer@example.com', now(), '{"provider":"email","providers":["email"],"tenant_id":"10000000-0000-4000-8000-000000000000"}'::jsonb, '{}'::jsonb, '', '', '', '', now(), now());
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at) values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'email', '{"sub":"11111111-1111-4111-8111-111111111111","email":"dev.admin@example.com","email_verified":true}'::jsonb, null, now(), now()),
  ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'email', '{"sub":"22222222-2222-4222-8222-222222222222","email":"dev.viewer@example.com","email_verified":true}'::jsonb, null, now(), now());

insert into public.tenant (id, tenant_id, name, slug) values
  ('10000000-0000-4000-8000-000000000000', '10000000-0000-4000-8000-000000000000', 'Demo Consulting Ltd', 'demo');

insert into app.enquiry_inbox (tenant_id) values ('10000000-0000-4000-8000-000000000000');

insert into public.app_user (id, tenant_id, display_name, email) values
  ('11111111-1111-4111-8111-111111111111', '10000000-0000-4000-8000-000000000000', 'Dev Admin', 'dev.admin@example.com'),
  ('22222222-2222-4222-8222-222222222222', '10000000-0000-4000-8000-000000000000', 'Dev Viewer', 'dev.viewer@example.com');

insert into public.role_assignment (tenant_id, kind, user_id, role, reason) values
  ('10000000-0000-4000-8000-000000000000', 'grant', '11111111-1111-4111-8111-111111111111', 'admin', 'local seed'),
  ('10000000-0000-4000-8000-000000000000', 'grant', '22222222-2222-4222-8222-222222222222', 'viewer', 'local seed');

insert into public.organisation (id, tenant_id, name, kind, website, sector) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000000', 'Harbourline Logistics Ltd', 'client', 'https://harbourline.example', 'Logistics'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000000', 'Fenwick & Doyle Engineering', 'prospect', 'https://fenwickdoyle.example', 'Engineering'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000000', 'Northgate Data Partners', 'partner', null, 'Data and analytics');

insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, job_title, email, lawful_basis) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000000', '20000000-0000-4000-8000-000000000001', 'Priya', 'Hartley', 'Operations Director', 'priya.hartley@harbourline.example', 'contract'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000000', '20000000-0000-4000-8000-000000000001', 'Tom', 'Okafor', 'Head of IT', 'tom.okafor@harbourline.example', 'contract'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000000', '20000000-0000-4000-8000-000000000002', 'Elena', 'Marsh', 'Managing Director', 'elena.marsh@fenwickdoyle.example', 'legitimate_interests'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000000', '20000000-0000-4000-8000-000000000003', 'Sam', 'Reyes', 'Founder', null, 'legitimate_interests');

insert into public.engagement (id, tenant_id, title, organisation_id, lead_contact_id, status, start_date, value_gbp, summary) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000000', 'AI readiness review', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'active', '2026-11-03', 8500.00, 'Review of data, processes and governance before automating dispatch planning.'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000000', 'Document triage pilot', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'proposed', '2027-01-12', 14000.00, null);

insert into public.engagement_contact (tenant_id, engagement_id, contact_id, role) values
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Sponsor'),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'Technical lead');

insert into public.diary_entry (tenant_id, kind, title, starts_at, ends_at, location, organisation_id, contact_id, engagement_id) values
  ('10000000-0000-4000-8000-000000000000', 'meeting', 'Readiness review workshop', date_trunc('day', now()) + interval '1 day 10 hours', date_trunc('day', now()) + interval '1 day 12 hours', 'Harbourline offices', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000000', 'call', 'Intro call with Elena', date_trunc('day', now()) + interval '3 days 14 hours', date_trunc('day', now()) + interval '3 days 14 hours 30 minutes', 'Teams', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', null),
  ('10000000-0000-4000-8000-000000000000', 'task', 'Send proposal draft', date_trunc('day', now()) + interval '2 days 9 hours', null, null, '20000000-0000-4000-8000-000000000002', null, '40000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000000', 'deadline', 'Readiness report due', date_trunc('day', now()) + interval '10 days', null, null, '20000000-0000-4000-8000-000000000001', null, '40000000-0000-4000-8000-000000000001');

insert into public.note (tenant_id, body, engagement_id) values
  ('10000000-0000-4000-8000-000000000000', 'Kick-off went well. Priya wants a short board summary as well as the full report.', '40000000-0000-4000-8000-000000000001');

-- Bank holidays and a sample programme for the AI readiness review.
insert into public.non_working_day (tenant_id, day, name) values
  ('10000000-0000-4000-8000-000000000000', '2026-12-25', 'Christmas Day'),
  ('10000000-0000-4000-8000-000000000000', '2026-12-28', 'Boxing Day (substitute day)'),
  ('10000000-0000-4000-8000-000000000000', '2027-01-01', 'New Year''s Day');
insert into public.programme_task (id, tenant_id, engagement_id, name, duration_days, percent_complete, sort_order) values
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Kick-off meeting', 0, 100, 1),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Stakeholder interviews', 10, 100, 2),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Data and systems review', 15, 60, 3),
  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Governance and risk review', 8, 40, 4),
  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Draft readiness report', 10, 0, 5),
  ('50000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Board summary', 3, 0, 6),
  ('50000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', 'Report issued', 0, 0, 7);
insert into public.programme_link (tenant_id, engagement_id, predecessor_id, successor_id, lag_days) values
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000005', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000005', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000005', '50000000-0000-4000-8000-000000000006', 0),
  ('10000000-0000-4000-8000-000000000000', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000006', '50000000-0000-4000-8000-000000000007', 0);

commit;
