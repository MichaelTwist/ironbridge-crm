-- Time and credits tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(16);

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
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B job', 'b2000000-0000-4000-8000-000000000001');

-- 1. Credit settings start with sensible defaults; checklist items carry a credit weight.
select is((select credit_name || ' ' || credit_value_gbp::int || ' ' || credits_per_hour::int || ' ' || credit_expiry_months
  from public.framework_setting where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 'Ingots 100 1 12',
  'credits start as Ingots worth £100, one an hour, expiring after 12 months');
select ok((select bool_and(credits > 0) from public.framework_task_template where tenant_id = 'a0000000-0000-4000-8000-000000000000'),
  'every standard task has a credit weight');

-- 2. Only an admin records credit; nobody edits or deletes it afterwards.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.credit_ledger (tenant_id, organisation_id, kind, credits, occurred_on)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'purchase', 10, '2026-12-01')$$,
  '42501', null, 'a member cannot record a purchase');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.credit_ledger (tenant_id, organisation_id, kind, credits, amount_gbp, occurred_on, expires_on)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'purchase', 15, 1500, '2026-12-01', '2027-12-01')$$,
  'an admin can record a purchase');
select throws_ok($$insert into public.credit_ledger (tenant_id, organisation_id, kind, credits, occurred_on)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'purchase', -5, '2026-12-01')$$,
  '23514', null, 'a purchase cannot be negative');
select throws_ok($$update public.credit_ledger set credits = 99$$, '42501', null, 'an admin cannot edit a ledger entry');
select throws_ok($$delete from public.credit_ledger$$, '42501', null, 'an admin cannot delete a ledger entry');

-- 3. A member logs time; a viewer cannot.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.time_entry (tenant_id, engagement_id, user_id, work_date, minutes, note)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-02', 90, 'Process walk')$$,
  'a member can log time');
select throws_ok($$insert into public.time_entry (tenant_id, engagement_id, user_id, work_date, minutes)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000002', '2026-12-02', 0)$$,
  '23514', null, 'time must be more than zero minutes');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.time_entry (tenant_id, engagement_id, user_id, work_date, minutes)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000003', '2026-12-02', 30)$$,
  '42501', null, 'a viewer cannot log time');
select is((select count(*)::int from public.time_entry), 1, 'a viewer can read the time logged');

-- 4. A checklist sub-task and its tick stay in step.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.programme_task (tenant_id, engagement_id, name, duration_days, credits, stage_id, gate_item_id)
  select 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', g.body, 0, 0.5, g.stage_id, g.id
  from public.framework_gate_item g join public.framework_stage s on s.id = g.stage_id
  where s.position = 1 order by g.sort_order limit 1;
update public.programme_task set percent_complete = 100 where gate_item_id is not null;
select is((select count(*)::int from public.engagement_gate_check where engagement_id = 'a4000000-0000-4000-8000-000000000001'), 1,
  'completing a checklist sub-task ticks the gate item');
delete from public.engagement_gate_check where engagement_id = 'a4000000-0000-4000-8000-000000000001';
select is((select percent_complete::int from public.programme_task where gate_item_id is not null), 0,
  'unticking the gate item reopens its sub-task');
insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body)
  select tenant_id, engagement_id, gate_item_id, stage_id, name from public.programme_task where gate_item_id is not null;
select is((select percent_complete::int from public.programme_task where gate_item_id is not null), 100,
  'ticking the gate item completes its sub-task');

-- 5. Another tenant sees none of A's credit or time, and cannot log time on A's engagement.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.credit_ledger) + (select count(*)::int from public.time_entry), 0,
  'another tenant sees none of A''s credit or time');
select throws_ok($$insert into public.time_entry (tenant_id, engagement_id, user_id, work_date, minutes)
  values ('b0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001',
    'bbbbbbbb-0000-4000-8000-000000000001', '2026-12-02', 30)$$,
  '23503', null, 'time cannot be logged against another tenant''s engagement');

select * from finish();
rollback;
