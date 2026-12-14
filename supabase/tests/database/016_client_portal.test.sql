-- Client portal tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(25);

-- Fixtures: tenant A (admin, member), tenant B (admin), and a client sign-in with no tenant.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', now(), '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}'),
  ('cccccccc-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cara.client@example.com', now(), '{}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Cara Client Ltd'),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Other Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, email) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Cara', 'Client', 'Cara.Client@Example.com'),
  ('a3000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'No', 'Email', null),
  ('a3000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000002', 'Ollie', 'Other', 'cara.client@example.com');
insert into public.engagement (id, tenant_id, ref, title, organisation_id, status, summary) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-901', 'Cara job', 'a2000000-0000-4000-8000-000000000001', 'active', 'INTERNAL-NOTE margin is thin'),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-902', 'Other job', 'a2000000-0000-4000-8000-000000000002', 'active', null);
insert into public.credit_ledger (tenant_id, organisation_id, kind, credits, amount_gbp, occurred_on, expires_on, note) values
  ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'purchase', 20, 2000, '2026-12-01', '2027-12-01', 'INTERNAL-NOTE discount agreed');

create function pg_temp.staff(uid uuid, tenant uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;
create function pg_temp.client(aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000001',
    'role', 'authenticated', 'aal', aal, 'email', 'cara.client@example.com', 'app_metadata', '{}'::json)::text, true);
  set local role authenticated;
$$;

-- 1. Only an admin gives portal access; the email and company come from the contact.
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.portal_access (tenant_id, contact_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a3000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'a member cannot give portal access');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.portal_access (id, tenant_id, contact_id, organisation_id, email)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000',
          'a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000002', 'someone@else.example')$$,
  'an admin can give a contact portal access');
select is((select email || ' ' || organisation_id from public.portal_access where id = 'a5000000-0000-4000-8000-000000000001'),
  'cara.client@example.com a2000000-0000-4000-8000-000000000001',
  'the email (lower case) and company are taken from the contact, whatever was sent');
select throws_ok($$insert into public.portal_access (tenant_id, contact_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a3000000-0000-4000-8000-000000000002')$$,
  '23514', null, 'a contact with no email cannot be given access');
select throws_ok($$insert into public.portal_access (tenant_id, contact_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a3000000-0000-4000-8000-000000000003')$$,
  '23505', null, 'one live access per email address');
select throws_ok($$update public.portal_access set email = 'x@example.com'$$, 'P0001', null,
  'access cannot be pointed at another email');
select throws_ok($$delete from public.portal_access$$, 'P0001', null, 'access is revoked, never deleted');

-- 2. Tenant B sees none of it.
reset role;
select pg_temp.staff('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.portal_access), 0, 'another tenant sees no portal access');

-- 3. The client: nothing before two-factor sign-in; afterwards only their own summary.
reset role;
select pg_temp.client('aal1');
select is(public.portal_view(), null, 'no portal data before two-factor sign-in');
reset role;
select pg_temp.client();
select ok(public.portal_me(), 'the client is recognised after two-factor sign-in');
select is(public.portal_view() -> 'organisation' ->> 'name', 'Cara Client Ltd', 'the client sees their own company');
select is(jsonb_array_length(public.portal_view() -> 'engagements'), 1, 'and only their own engagement');
select is((public.portal_view() -> 'ledger' -> 0 ->> 'credits')::numeric, 20.0, 'and their prepaid credit');
select ok(position('INTERNAL-NOTE' in public.portal_view()::text) = 0, 'no internal notes or summaries reach the client');
select ok(public.portal_view() -> 'ledger' -> 0 -> 'amount_gbp' is null, 'no amounts paid or costs reach the client');
select is((select count(*)::int from public.organisation) + (select count(*)::int from public.credit_ledger)
  + (select count(*)::int from public.engagement) + (select count(*)::int from public.contact), 0,
  'the client cannot read any staff table directly');
select throws_ok($$insert into public.gate_signoff (tenant_id, engagement_id, stage_id, portal_access_id, kind, signed_name)
  select 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', id,
    'a5000000-0000-4000-8000-000000000001', 'sign', 'Cara' from public.framework_stage limit 1$$,
  '42501', null, 'nobody writes a sign-off directly');

-- 4. Gate sign-off: only when every checklist item of the stage is ticked, only on their own work.
reset role;
create temp table s1 as select id from public.framework_stage
  where tenant_id = 'a0000000-0000-4000-8000-000000000000' order by position limit 1;
grant select on s1 to authenticated;
select pg_temp.client();
select throws_ok($$select public.portal_sign_gate('a4000000-0000-4000-8000-000000000001', (select id from s1), 'Cara Client')$$,
  '23514', null, 'a stage with open checklist items cannot be signed off');
reset role;
insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body)
  select tenant_id, 'a4000000-0000-4000-8000-000000000001', id, stage_id, body
  from public.framework_gate_item where stage_id = (select id from s1);
insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body)
  select tenant_id, 'a4000000-0000-4000-8000-000000000002', id, stage_id, body
  from public.framework_gate_item where stage_id = (select id from s1);
select pg_temp.client();
select lives_ok($$select public.portal_sign_gate('a4000000-0000-4000-8000-000000000001', (select id from s1), 'Cara Client', 'Happy with this')$$,
  'the client signs off a finished stage');
select throws_ok($$select public.portal_sign_gate('a4000000-0000-4000-8000-000000000001', (select id from s1), 'Cara Client')$$,
  '23505', null, 'it cannot be signed off twice');
select throws_ok($$select public.portal_sign_gate('a4000000-0000-4000-8000-000000000002', (select id from s1), 'Cara Client')$$,
  '42501', null, 'the client cannot sign off another company''s work');
select lives_ok($$select public.portal_withdraw_gate('a4000000-0000-4000-8000-000000000001', (select id from s1), 'Cara Client', 'Found an issue')$$,
  'the client can withdraw a sign-off');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select string_agg(kind, ',' order by seq) from public.gate_signoff), 'sign,withdraw',
  'staff see the sign-off and the withdrawal');

-- 5. Revoked access stops at once.
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
update public.portal_access set revoked_at = now() where id = 'a5000000-0000-4000-8000-000000000001';
reset role;
select pg_temp.client();
select is(public.portal_view(), null, 'revoked access sees nothing');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is((select revoked_by from public.portal_access where id = 'a5000000-0000-4000-8000-000000000001'),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'who revoked it is recorded');

select * from finish();
rollback;
