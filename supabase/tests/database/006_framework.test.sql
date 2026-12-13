-- Framework (FORGE) tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(14);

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

-- 1. Every new tenant starts with the five FORGE stages and their checklists.
select is((select string_agg(name, ',' order by position) from public.framework_stage
  where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 'Find,Order,Reimagine,Gauge,Embed',
  'a new tenant starts with the FORGE stages');
select ok((select count(*) from public.framework_gate_item where tenant_id = 'a0000000-0000-4000-8000-000000000000') > 10
  and (select count(*) from public.framework_task_template where tenant_id = 'a0000000-0000-4000-8000-000000000000') > 10,
  'a new tenant starts with gate checklists and standard tasks');
select is((select name from public.framework_setting where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 'FORGE',
  'the framework is called FORGE to begin with');

-- 2. Only an admin reshapes the framework.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.framework_stage set name = 'Hack'$$), 0,
  'a member cannot rename a stage');
select is((select count(*)::int from public.framework_stage), 5, 'a member sees only their tenant''s stages');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.framework_stage set name = 'Discover' where position = 1$$), 1,
  'an admin can rename a stage');
select is(pg_temp.affected($$update public.framework_setting set name = 'IronBridge Way'$$), 1,
  'an admin can rename the framework');

-- 3. A member staged a task and ticks a gate item; they cannot use another tenant's stage.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.programme_task (tenant_id, engagement_id, name, stage_id)
  select 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Walk-through', id
  from public.framework_stage where position = 1$$,
  'a member can add a task to a stage');
select lives_ok($$insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body)
  select 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', g.id, g.stage_id, g.body
  from public.framework_gate_item g join public.framework_stage s on s.id = g.stage_id
  where s.position = 1 order by g.sort_order limit 1$$,
  'a member can tick a gate item');
reset role;
create temp table b_stage as select id from public.framework_stage
  where tenant_id = 'b0000000-0000-4000-8000-000000000000' and position = 1;
grant select on b_stage to authenticated;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.programme_task (tenant_id, engagement_id, name, stage_id)
  select 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Sneaky', id from b_stage$$,
  '23503', null, 'a task cannot use another tenant''s stage');

-- 4. A viewer reads but cannot tick.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.engagement_gate_check (tenant_id, engagement_id, body)
  values ('a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Viewer tick')$$,
  '42501', null, 'a viewer cannot tick a gate item');

-- 5. Removing a checklist item or a stage keeps the ticked record and the tasks.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
delete from public.framework_stage where position = 1;
select is((select count(*)::int from public.engagement_gate_check where gate_item_id is null and stage_id is null), 1,
  'a tick survives its stage being removed, with its wording kept');
select is((select count(*)::int from public.programme_task where name = 'Walk-through' and stage_id is null), 1,
  'tasks survive their stage being removed');

-- 6. Another tenant sees none of A's ticks.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.engagement_gate_check), 0, 'another tenant sees none of A''s ticks');

select * from finish();
rollback;
