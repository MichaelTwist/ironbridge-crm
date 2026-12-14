-- Follow-ups on quotes and deals (run with: supabase test db). Rolled back. Fictional data only.
begin;
select plan(5);

insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd');

insert into public.sales_document (id, tenant_id, kind, organisation_id, title) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001', 'Discovery'),
  ('a5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001', 'Pilot');
select is((select follow_up_on from public.sales_document where id = 'a5000000-0000-4000-8000-000000000001'), null,
  'a draft quote has no follow-up date');

update public.sales_document set status = 'sent' where id = 'a5000000-0000-4000-8000-000000000001';
select is((select follow_up_on from public.sales_document where id = 'a5000000-0000-4000-8000-000000000001'),
  (now() at time zone 'Europe/London')::date + 7, 'sending a quote sets a follow-up a week later');

update public.sales_document set follow_up_on = '2027-03-01', status = 'sent' where id = 'a5000000-0000-4000-8000-000000000002';
select is((select follow_up_on from public.sales_document where id = 'a5000000-0000-4000-8000-000000000002'),
  '2027-03-01'::date, 'a chosen follow-up date is kept');

select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, title, follow_up_on)
  values ('a0000000-0000-4000-8000-000000000000', 'order', 'a2000000-0000-4000-8000-000000000001', 'Order', '2027-01-01')$$,
  '23514', null, 'only quotes have follow-up dates');

insert into public.deal (tenant_id, title, organisation_id, next_step, next_step_on)
  values ('a0000000-0000-4000-8000-000000000000', 'AI pilot', 'a2000000-0000-4000-8000-000000000001', 'Call about the proposal', '2027-01-05');
select is((select next_step from public.deal where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 'Call about the proposal', 'a deal keeps its next step');

select * from finish();
rollback;
