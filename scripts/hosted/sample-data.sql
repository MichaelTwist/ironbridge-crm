-- Sample data for trying out the hosted CRM. FICTIONAL people and companies only (example
-- domains), per CLAUDE.md hard rule 6. Every id starts with 5a3b1e so the set can be removed in
-- one go with scripts/hosted/remove-sample-data.sql. Recorded in the audit trail as 'system'.
-- Run in the Supabase SQL editor (it uses the only tenant in the database).
begin;
select set_config('app.source', 'system', true);
select set_config('app.reason', 'Sample data for trying out the CRM', true);

create temporary table s_tenant on commit drop as select id from public.tenant limit 1;

insert into public.organisation (id, tenant_id, name, kind, website, email, phone, address, postcode, sector)
select v.id::uuid, (select id from s_tenant), v.name, v.kind, v.website, v.email, v.phone, v.address, v.postcode, v.sector
from (values
  ('5a3b1e10-0000-4000-8000-000000000001', 'Ashcombe Precision Castings Ltd', 'client', 'https://ashcombe-castings.example', 'info@ashcombe-castings.example', '01632 960001', 'Unit 4, Foundry Way, Exampleton', 'EX1 2AB', 'Manufacturing'),
  ('5a3b1e10-0000-4000-8000-000000000002', 'Ridgeway Fabrication Ltd', 'client', 'https://ridgeway-fab.example', 'office@ridgeway-fab.example', '01632 960002', '12 Mill Lane, Sampleford', 'SF3 4CD', 'Steel fabrication'),
  ('5a3b1e10-0000-4000-8000-000000000003', 'Kestrel Valve Systems', 'prospect', 'https://kestrel-valves.example', null, '01632 960003', null, null, 'Engineering'),
  ('5a3b1e10-0000-4000-8000-000000000004', 'Marlow & Pike Facilities', 'client', 'https://marlowpike.example', 'hello@marlowpike.example', '01632 960004', '3 Station Road, Demoville', 'DV5 6EF', 'Facilities management'),
  ('5a3b1e10-0000-4000-8000-000000000005', 'Brightwater Analytics', 'partner', 'https://brightwater.example', null, null, null, null, 'Data and analytics'),
  ('5a3b1e10-0000-4000-8000-000000000006', 'Tanyard Print Supplies', 'supplier', null, 'orders@tanyard.example', '01632 960006', null, null, 'Printing')
) as v (id, name, kind, website, email, phone, address, postcode, sector);

insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, job_title, email, phone, lawful_basis)
select v.id::uuid, (select id from s_tenant), v.org::uuid, v.fn, v.ln, v.title, v.email, v.phone, v.basis
from (values
  ('5a3b1e20-0000-4000-8000-000000000001', '5a3b1e10-0000-4000-8000-000000000001', 'Helen', 'Strand', 'Operations Director', 'helen.strand@ashcombe-castings.example', '07700 900101', 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000002', '5a3b1e10-0000-4000-8000-000000000001', 'Raj', 'Mistry', 'Quality Manager', 'raj.mistry@ashcombe-castings.example', '07700 900102', 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000003', '5a3b1e10-0000-4000-8000-000000000002', 'Gareth', 'Lloyd', 'Managing Director', 'gareth.lloyd@ridgeway-fab.example', '07700 900103', 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000004', '5a3b1e10-0000-4000-8000-000000000002', 'Nadia', 'Ferris', 'SHEQ Lead', 'nadia.ferris@ridgeway-fab.example', null, 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000005', '5a3b1e10-0000-4000-8000-000000000003', 'Owen', 'Price', 'Engineering Manager', 'owen.price@kestrel-valves.example', null, 'legitimate_interests'),
  ('5a3b1e20-0000-4000-8000-000000000006', '5a3b1e10-0000-4000-8000-000000000004', 'Claire', 'Benton', 'Finance Director', 'claire.benton@marlowpike.example', '07700 900106', 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000007', '5a3b1e10-0000-4000-8000-000000000004', 'Dev', 'Anand', 'Head of Operations', 'dev.anand@marlowpike.example', null, 'contract'),
  ('5a3b1e20-0000-4000-8000-000000000008', '5a3b1e10-0000-4000-8000-000000000005', 'Lucy', 'Hale', 'Founder', 'lucy.hale@brightwater.example', null, 'legitimate_interests'),
  ('5a3b1e20-0000-4000-8000-000000000009', '5a3b1e10-0000-4000-8000-000000000006', 'Pete', 'Walsh', 'Account Manager', 'pete.walsh@tanyard.example', null, 'contract')
) as v (id, org, fn, ln, title, email, phone, basis);

insert into public.engagement (id, tenant_id, title, organisation_id, lead_contact_id, status, start_date, end_date, value_gbp, summary)
select v.id::uuid, (select id from s_tenant), v.title, v.org::uuid, v.lead::uuid, v.status, v.sd::date, v.ed::date, v.val, v.summary
from (values
  ('5a3b1e30-0000-4000-8000-000000000001', 'Shop-floor data review', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000001', 'active', '2026-11-16', '2026-12-23', 9500.00, 'Review of machine and quality data to find where scrap and rework come from.'),
  ('5a3b1e30-0000-4000-8000-000000000002', 'Quality system refresh (ISO 9001)', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000003', 'active', '2026-12-01', '2027-03-12', 12000.00, 'Bring the quality manual and procedures up to date before the surveillance audit.'),
  ('5a3b1e30-0000-4000-8000-000000000003', 'AI quoting assistant pilot', '5a3b1e10-0000-4000-8000-000000000004', '5a3b1e20-0000-4000-8000-000000000006', 'active', '2027-01-04', '2027-03-26', 18500.00, 'Pilot an assistant that drafts maintenance quotes from past jobs.'),
  ('5a3b1e30-0000-4000-8000-000000000004', 'Valve test data automation', '5a3b1e10-0000-4000-8000-000000000003', '5a3b1e20-0000-4000-8000-000000000005', 'proposed', '2027-02-01', null, 7500.00, 'Proposal sent; waiting for a decision.'),
  ('5a3b1e30-0000-4000-8000-000000000005', 'Health and safety risk register', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000004', 'closed', '2026-09-07', '2026-10-30', 4200.00, 'Delivered and signed off.')
) as v (id, title, org, lead, status, sd, ed, val, summary);

insert into public.engagement_contact (tenant_id, engagement_id, contact_id, role)
select (select id from s_tenant), v.e::uuid, v.c::uuid, v.role
from (values
  ('5a3b1e30-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000001', 'Sponsor'),
  ('5a3b1e30-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000002', 'Day-to-day contact'),
  ('5a3b1e30-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000003', 'Sponsor'),
  ('5a3b1e30-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000004', 'Process owner'),
  ('5a3b1e30-0000-4000-8000-000000000003', '5a3b1e20-0000-4000-8000-000000000006', 'Sponsor'),
  ('5a3b1e30-0000-4000-8000-000000000003', '5a3b1e20-0000-4000-8000-000000000007', 'Day-to-day contact')
) as v (e, c, role);

-- Programmes. Shop-floor review: one task behind plan and a finish past the end date (red).
-- ISO 9001 refresh: on plan (green). AI quoting pilot: starts in January (green).
insert into public.programme_task (id, tenant_id, engagement_id, name, duration_days, percent_complete, sort_order)
select v.id::uuid, (select id from s_tenant), v.e::uuid, v.name, v.dur, v.pct, v.ord
from (values
  ('5a3b1e50-0000-4000-8000-000000000101', '5a3b1e30-0000-4000-8000-000000000001', 'Kick-off meeting', 0, 100, 1),
  ('5a3b1e50-0000-4000-8000-000000000102', '5a3b1e30-0000-4000-8000-000000000001', 'Site visits and interviews', 5, 100, 2),
  ('5a3b1e50-0000-4000-8000-000000000103', '5a3b1e30-0000-4000-8000-000000000001', 'Data collection', 10, 100, 3),
  ('5a3b1e50-0000-4000-8000-000000000104', '5a3b1e30-0000-4000-8000-000000000001', 'Process mapping', 4, 75, 4),
  ('5a3b1e50-0000-4000-8000-000000000105', '5a3b1e30-0000-4000-8000-000000000001', 'Data analysis', 8, 50, 5),
  ('5a3b1e50-0000-4000-8000-000000000106', '5a3b1e30-0000-4000-8000-000000000001', 'Findings workshop', 1, 0, 6),
  ('5a3b1e50-0000-4000-8000-000000000107', '5a3b1e30-0000-4000-8000-000000000001', 'Final report', 7, 0, 7),
  ('5a3b1e50-0000-4000-8000-000000000108', '5a3b1e30-0000-4000-8000-000000000001', 'Report issued', 0, 0, 8),
  ('5a3b1e50-0000-4000-8000-000000000201', '5a3b1e30-0000-4000-8000-000000000002', 'Gap analysis', 8, 100, 1),
  ('5a3b1e50-0000-4000-8000-000000000202', '5a3b1e30-0000-4000-8000-000000000002', 'Process owner workshops', 6, 30, 2),
  ('5a3b1e50-0000-4000-8000-000000000203', '5a3b1e30-0000-4000-8000-000000000002', 'Draft procedures', 15, 0, 3),
  ('5a3b1e50-0000-4000-8000-000000000204', '5a3b1e30-0000-4000-8000-000000000002', 'Staff briefings', 3, 0, 4),
  ('5a3b1e50-0000-4000-8000-000000000205', '5a3b1e30-0000-4000-8000-000000000002', 'Internal audit', 5, 0, 5),
  ('5a3b1e50-0000-4000-8000-000000000206', '5a3b1e30-0000-4000-8000-000000000002', 'Management review', 1, 0, 6),
  ('5a3b1e50-0000-4000-8000-000000000207', '5a3b1e30-0000-4000-8000-000000000002', 'Ready for surveillance audit', 0, 0, 7),
  ('5a3b1e50-0000-4000-8000-000000000301', '5a3b1e30-0000-4000-8000-000000000003', 'Discovery and past-job data', 5, 0, 1),
  ('5a3b1e50-0000-4000-8000-000000000302', '5a3b1e30-0000-4000-8000-000000000003', 'Prototype build', 15, 0, 2),
  ('5a3b1e50-0000-4000-8000-000000000303', '5a3b1e30-0000-4000-8000-000000000003', 'User testing with estimators', 5, 0, 3),
  ('5a3b1e50-0000-4000-8000-000000000304', '5a3b1e30-0000-4000-8000-000000000003', 'Pilot results and go/no-go', 0, 0, 4)
) as v (id, e, name, dur, pct, ord);

insert into public.programme_link (id, tenant_id, engagement_id, predecessor_id, successor_id, lag_days)
select v.id::uuid, (select id from s_tenant), v.e::uuid, v.p::uuid, v.s::uuid, v.lag
from (values
  ('5a3b1e60-0000-4000-8000-000000000101', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000101', '5a3b1e50-0000-4000-8000-000000000102', 0),
  ('5a3b1e60-0000-4000-8000-000000000102', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000102', '5a3b1e50-0000-4000-8000-000000000103', 0),
  ('5a3b1e60-0000-4000-8000-000000000103', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000102', '5a3b1e50-0000-4000-8000-000000000104', 0),
  ('5a3b1e60-0000-4000-8000-000000000104', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000103', '5a3b1e50-0000-4000-8000-000000000105', 0),
  ('5a3b1e60-0000-4000-8000-000000000105', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000104', '5a3b1e50-0000-4000-8000-000000000106', 0),
  ('5a3b1e60-0000-4000-8000-000000000106', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000105', '5a3b1e50-0000-4000-8000-000000000106', 0),
  ('5a3b1e60-0000-4000-8000-000000000107', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000106', '5a3b1e50-0000-4000-8000-000000000107', 0),
  ('5a3b1e60-0000-4000-8000-000000000108', '5a3b1e30-0000-4000-8000-000000000001', '5a3b1e50-0000-4000-8000-000000000107', '5a3b1e50-0000-4000-8000-000000000108', 0),
  ('5a3b1e60-0000-4000-8000-000000000201', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000201', '5a3b1e50-0000-4000-8000-000000000202', 0),
  ('5a3b1e60-0000-4000-8000-000000000202', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000202', '5a3b1e50-0000-4000-8000-000000000203', 0),
  ('5a3b1e60-0000-4000-8000-000000000203', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000203', '5a3b1e50-0000-4000-8000-000000000204', 0),
  ('5a3b1e60-0000-4000-8000-000000000204', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000204', '5a3b1e50-0000-4000-8000-000000000205', 5),
  ('5a3b1e60-0000-4000-8000-000000000205', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000205', '5a3b1e50-0000-4000-8000-000000000206', 0),
  ('5a3b1e60-0000-4000-8000-000000000206', '5a3b1e30-0000-4000-8000-000000000002', '5a3b1e50-0000-4000-8000-000000000206', '5a3b1e50-0000-4000-8000-000000000207', 0),
  ('5a3b1e60-0000-4000-8000-000000000301', '5a3b1e30-0000-4000-8000-000000000003', '5a3b1e50-0000-4000-8000-000000000301', '5a3b1e50-0000-4000-8000-000000000302', 0),
  ('5a3b1e60-0000-4000-8000-000000000302', '5a3b1e30-0000-4000-8000-000000000003', '5a3b1e50-0000-4000-8000-000000000302', '5a3b1e50-0000-4000-8000-000000000303', 0),
  ('5a3b1e60-0000-4000-8000-000000000303', '5a3b1e30-0000-4000-8000-000000000003', '5a3b1e50-0000-4000-8000-000000000303', '5a3b1e50-0000-4000-8000-000000000304', 0)
) as v (id, e, p, s, lag);

-- Diary: this week, next week and the week after (times are UK time; December is GMT).
insert into public.diary_entry (id, tenant_id, kind, title, starts_at, ends_at, all_day, location, organisation_id, contact_id, engagement_id)
select v.id::uuid, (select id from s_tenant), v.kind, v.title, v.s::timestamptz, v.e::timestamptz, v.allday, v.loc, v.org::uuid, v.con::uuid, v.eng::uuid
from (values
  ('5a3b1e40-0000-4000-8000-000000000001', 'meeting', 'Data analysis check-in', '2026-12-11 10:00+00', '2026-12-11 11:00+00', false, 'Teams', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000002', '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e40-0000-4000-8000-000000000002', 'call', 'Intro call with Owen', '2026-12-11 14:00+00', '2026-12-11 14:30+00', false, 'Phone', '5a3b1e10-0000-4000-8000-000000000003', '5a3b1e20-0000-4000-8000-000000000005', '5a3b1e30-0000-4000-8000-000000000004'),
  ('5a3b1e40-0000-4000-8000-000000000003', 'meeting', 'Process owner workshop 1', '2026-12-14 09:30+00', '2026-12-14 12:30+00', false, 'Ridgeway Fabrication, Sampleford', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000004', '5a3b1e30-0000-4000-8000-000000000002'),
  ('5a3b1e40-0000-4000-8000-000000000004', 'task', 'Chase Kestrel on the proposal', '2026-12-15 09:00+00', null, false, null, '5a3b1e10-0000-4000-8000-000000000003', '5a3b1e20-0000-4000-8000-000000000005', '5a3b1e30-0000-4000-8000-000000000004'),
  ('5a3b1e40-0000-4000-8000-000000000005', 'meeting', 'Pilot scoping with Claire and Dev', '2026-12-15 13:00+00', '2026-12-15 14:30+00', false, 'Marlow & Pike, Demoville', '5a3b1e10-0000-4000-8000-000000000004', '5a3b1e20-0000-4000-8000-000000000006', '5a3b1e30-0000-4000-8000-000000000003'),
  ('5a3b1e40-0000-4000-8000-000000000006', 'meeting', 'Coffee with Lucy (Brightwater)', '2026-12-16 08:30+00', '2026-12-16 09:15+00', false, 'Exampleton', '5a3b1e10-0000-4000-8000-000000000005', '5a3b1e20-0000-4000-8000-000000000008', null),
  ('5a3b1e40-0000-4000-8000-000000000007', 'meeting', 'Findings workshop', '2026-12-17 10:00+00', '2026-12-17 13:00+00', false, 'Ashcombe Castings, Exampleton', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000001', '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e40-0000-4000-8000-000000000008', 'meeting', 'Process owner workshop 2', '2026-12-18 09:30+00', '2026-12-18 12:30+00', false, 'Ridgeway Fabrication, Sampleford', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000004', '5a3b1e30-0000-4000-8000-000000000002'),
  ('5a3b1e40-0000-4000-8000-000000000009', 'deadline', 'Shop-floor report due', '2026-12-23 00:00+00', null, true, null, '5a3b1e10-0000-4000-8000-000000000001', null, '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e40-0000-4000-8000-000000000010', 'call', 'Year-end catch-up with Gareth', '2026-12-22 15:00+00', '2026-12-22 15:30+00', false, 'Teams', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000003', '5a3b1e30-0000-4000-8000-000000000002'),
  ('5a3b1e40-0000-4000-8000-000000000011', 'task', 'Order printed report binders', '2026-12-21 10:00+00', null, false, null, '5a3b1e10-0000-4000-8000-000000000006', '5a3b1e20-0000-4000-8000-000000000009', null),
  ('5a3b1e40-0000-4000-8000-000000000012', 'meeting', 'Kick-off: AI quoting pilot', '2027-01-04 10:00+00', '2027-01-04 11:30+00', false, 'Marlow & Pike, Demoville', '5a3b1e10-0000-4000-8000-000000000004', '5a3b1e20-0000-4000-8000-000000000006', '5a3b1e30-0000-4000-8000-000000000003'),
  ('5a3b1e40-0000-4000-8000-000000000013', 'meeting', 'Data collection review', '2026-12-04 14:00+00', '2026-12-04 15:00+00', false, 'Teams', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e20-0000-4000-8000-000000000002', '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e40-0000-4000-8000-000000000014', 'meeting', 'Gap analysis walk-through', '2026-12-09 10:00+00', '2026-12-09 11:30+00', false, 'Ridgeway Fabrication, Sampleford', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e20-0000-4000-8000-000000000003', '5a3b1e30-0000-4000-8000-000000000002')
) as v (id, kind, title, s, e, allday, loc, org, con, eng);

insert into public.note (id, tenant_id, body, organisation_id, engagement_id)
select v.id::uuid, (select id from s_tenant), v.body, case when v.eng is null then v.org::uuid end, v.eng::uuid
from (values
  ('5a3b1e70-0000-4000-8000-000000000001', 'Helen wants the findings in a one-page summary for the board as well as the full report.', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e70-0000-4000-8000-000000000002', 'Process mapping slipped: the second shift supervisor was off sick. Catching up next week.', '5a3b1e10-0000-4000-8000-000000000001', '5a3b1e30-0000-4000-8000-000000000001'),
  ('5a3b1e70-0000-4000-8000-000000000003', 'Surveillance audit booked for late March. Nadia owns the procedures.', '5a3b1e10-0000-4000-8000-000000000002', '5a3b1e30-0000-4000-8000-000000000002'),
  ('5a3b1e70-0000-4000-8000-000000000004', 'Owen liked the idea but needs sign-off from their parent company.', '5a3b1e10-0000-4000-8000-000000000003', '5a3b1e30-0000-4000-8000-000000000004')
) as v (id, body, org, eng);

-- Enquiries entered by hand (source 'manual', so no alert email goes out).
insert into public.enquiry (id, tenant_id, source, name, company, email, business_size, message, status, received_at)
select v.id::uuid, (select id from s_tenant), 'manual', v.name, v.company, v.email, v.size, v.msg, v.status, v.at::timestamptz
from (values
  ('5a3b1e80-0000-4000-8000-000000000001', 'Jordan Pell', 'Pell Joinery Ltd', 'jordan@pelljoinery.example', '10-49', 'We spend hours each week re-keying orders into our job system. Could AI help?', 'new', '2026-12-10 08:12+00'),
  ('5a3b1e80-0000-4000-8000-000000000002', 'Amira Cole', 'Coleman Plating', 'amira@colemanplating.example', '50-249', 'Looking for help getting ready for ISO 9001 certification next year.', 'contacted', '2026-12-07 16:40+00'),
  ('5a3b1e80-0000-4000-8000-000000000003', 'Ben Hughes', null, 'ben.hughes@example.com', '1-9', 'Do you do one-day workshops on using AI safely?', 'new', '2026-12-09 19:05+00')
) as v (id, name, company, email, size, msg, status, at);

commit;
