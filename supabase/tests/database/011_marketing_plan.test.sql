-- Marketing plan tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(10);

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

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.marketing_plan (id, tenant_id, name) values
  ('a8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Launch plan');
insert into public.campaign (id, tenant_id, name, subject, body) values
  ('a7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Draft', 'S', 'B');
insert into public.marketing_item (id, tenant_id, plan_id, ref, title, kind, due_on, owner_id, campaign_id) values
  ('a9000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a8000000-0000-4000-8000-000000000001',
   'MKT-001', 'Send newsletter', 'campaign', '2027-01-15', 'aaaaaaaa-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.marketing_item), 1, 'a member adds an activity');
select throws_ok($$insert into public.marketing_item (tenant_id, plan_id, ref, title) values
  ('a0000000-0000-4000-8000-000000000000', 'a8000000-0000-4000-8000-000000000001', 'MKT-001', 'Again')$$, '23505', null, 'refs are unique in a plan');
select throws_ok($$insert into public.marketing_item (tenant_id, plan_id, ref, title, start_on, due_on) values
  ('a0000000-0000-4000-8000-000000000000', 'a8000000-0000-4000-8000-000000000001', 'MKT-002', 'Backwards', '2027-02-01', '2027-01-01')$$, '23514', null, 'due can''t be before start');
select throws_ok($$insert into public.marketing_item (tenant_id, plan_id, ref, title, kind) values
  ('a0000000-0000-4000-8000-000000000000', 'a8000000-0000-4000-8000-000000000001', 'MKT-003', 'Odd', 'video')$$, '23514', null, 'only known kinds');

update public.marketing_item set status = 'done' where id = 'a9000000-0000-4000-8000-000000000001';
select is((select done_on from public.marketing_item where id = 'a9000000-0000-4000-8000-000000000001'),
  (now() at time zone 'Europe/London')::date, 'marking done stamps the London date');
update public.marketing_item set status = 'in_progress' where id = 'a9000000-0000-4000-8000-000000000001';
select is((select done_on from public.marketing_item where id = 'a9000000-0000-4000-8000-000000000001'), null, 'reopening clears it');

delete from public.campaign where id = 'a7000000-0000-4000-8000-000000000001';
select is((select campaign_id from public.marketing_item where id = 'a9000000-0000-4000-8000-000000000001'), null,
  'deleting a draft campaign unlinks the activity');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.marketing_plan (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'V')$$,
  '42501', null, 'a viewer cannot create a plan');
select is(pg_temp.affected($$update public.marketing_item set title = 'Viewer edit'$$), 0, 'a viewer cannot change activities');

reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.marketing_item), 0, 'another tenant sees no activities');

select * from finish();
rollback;
