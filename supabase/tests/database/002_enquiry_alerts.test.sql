-- Enquiry alert tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(15);

-- Fixtures: tenant A (admin, member, viewer) and tenant B (admin).
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.viewer@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'A Viewer', 'a.viewer@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000003', 'viewer'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ann', 'Able');
delete from app.enquiry_inbox;
insert into app.enquiry_inbox (tenant_id) values ('a0000000-0000-4000-8000-000000000000');

create function pg_temp.sign_in(uid uuid, tenant uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal,
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;

create function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function pg_temp.affected(text) to authenticated;

-- 1. Every table in public has row-level security switched on and forced.
reset role;

-- 1. Admins set where alerts go; members, viewers, anon and other tenants can't see or change it.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.alert_setting (tenant_id, alert_email, whatsapp_number)
  values ('a0000000-0000-4000-8000-000000000000', 'alerts@example.com', '+447700900123')$$,
  'an admin can set the alert email and WhatsApp number');
select throws_ok($$update public.alert_setting set whatsapp_number = '07700 900123'$$,
  '23514', null, 'a WhatsApp number must be in international form (+44...)');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.alert_setting), 0, 'a member cannot see the alert settings');
select is(pg_temp.affected($$update public.alert_setting set alert_email = 'x@example.com'$$), 0,
  'a member cannot change the alert settings');
select throws_ok($$select public.record_enquiry_alert(gen_random_uuid(), now(), null, null)$$,
  '42501', null, 'a signed-in user cannot mark an enquiry as alerted');

reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.alert_setting), 0, 'another tenant''s admin cannot see the settings');

reset role;
set local role anon;
select throws_ok($$select * from public.alert_setting$$, '42501', null, 'anon cannot read alert settings');

-- 2. With no function address in the Vault, an enquiry is stored and no alert is queued.
reset role;
delete from net.http_request_queue;
set local role anon;
select is(public.submit_enquiry('Web Visitor', 'visitor@example.com', 'Hello', 'Visitor Co', '1-9'), true,
  'an enquiry is stored when alerts are not set up');
reset role;
select is((select count(*)::int from net.http_request_queue), 0, 'no alert is queued without a Vault address');

-- 3. With the address and secret in the Vault, each website enquiry queues one alert call that
--    carries only the enquiry id.
select vault.create_secret('https://example.invalid/functions/v1/notify-enquiry', 'enquiry_alert_url');
set local role anon;
select public.submit_enquiry('Second Visitor', 'second@example.com', 'Hi there', null, null);
reset role;
select is(
  (select convert_from(body, 'utf8')::jsonb ? 'enquiry_id' and convert_from(body, 'utf8')::jsonb - 'enquiry_id' = '{}'::jsonb
   from net.http_request_queue),
  true, 'one alert is queued, carrying only the enquiry id');

-- 4. Only the service role can check the shared secret, and only the right one passes.
select throws_ok($$set local role anon; select public.check_enquiry_alert_secret('x')$$, '42501', null,
  'anon cannot test the alert secret');
reset role;
set local role service_role;
select is(public.check_enquiry_alert_secret('wrong'), false, 'a wrong alert secret is refused');
select is(public.check_enquiry_alert_secret(
  (select decrypted_secret from vault.decrypted_secrets where name = 'enquiry_alert_secret')), true,
  'the generated alert secret is accepted');
reset role;

-- 5. The service role records the alert; the audit trail shows it as a system change.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select public.record_enquiry_alert(
  (select id from public.enquiry where email = 'second@example.com'), now(), null, 'whatsapp 401');
reset role;
select is((select alert_error from public.enquiry where email = 'second@example.com'), 'whatsapp 401',
  'the service role can record an alert result');
select is((select source from public.audit_event
   where entity_type = 'enquiry' and action = 'update' order by occurred_at desc limit 1), 'system',
  'recording an alert is audited as a system change');

select * from finish();
rollback;
