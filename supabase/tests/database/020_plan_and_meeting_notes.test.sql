-- Notes on plan items and diary entries (run with: supabase test db). Rolled back at the end. Fictional data only.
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
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B job', 'b2000000-0000-4000-8000-000000000001');
insert into public.programme_task (id, tenant_id, engagement_id, name) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Process mapping'),
  ('b5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'b4000000-0000-4000-8000-000000000001', 'B task');
insert into public.diary_entry (id, tenant_id, kind, title, starts_at, organisation_id, engagement_id) values
  ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Workshop', '2027-01-12 10:00+00', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001');

-- 1. A member adds a note to a plan item.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.note (tenant_id, body, programme_task_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Client wants the as-is map first', 'a5000000-0000-4000-8000-000000000001')$$,
  'a member can add a note to a plan item');

-- Meeting notes on a diary entry.
select lives_ok($$insert into public.note (tenant_id, body, diary_entry_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Agreed to map the order process first', 'a6000000-0000-4000-8000-000000000001')$$,
  'a member can add a note to a diary entry');
select is((select count(*)::int from public.note n join public.diary_entry d on d.id = n.diary_entry_id
  where d.organisation_id = 'a2000000-0000-4000-8000-000000000001'), 1,
  'a meeting note can be found through the company the meeting is linked to');

-- 2. A note still belongs to exactly one record.
select throws_ok($$insert into public.note (tenant_id, body, engagement_id, programme_task_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Two homes', 'a4000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'a note can''t belong to a plan item and an engagement at once');

-- 3. A note can't point at another tenant's plan item.
select throws_ok($$insert into public.note (tenant_id, body, programme_task_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Wrong tenant', 'b5000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'a note can''t point at another tenant''s plan item');

-- 4. A viewer reads plan item notes but can't add one.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.note where programme_task_id = 'a5000000-0000-4000-8000-000000000001'), 1,
  'a viewer can read a plan item''s notes');
select throws_ok($$insert into public.note (tenant_id, body, programme_task_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Viewer note', 'a5000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'a viewer can''t add a note');

-- 5. Another tenant sees nothing.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.note where programme_task_id is not null), 0,
  'another tenant can''t see plan item notes');

-- 6. Deleting the plan item removes its notes.
reset role;
delete from public.programme_task where id = 'a5000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.note where programme_task_id = 'a5000000-0000-4000-8000-000000000001'), 0,
  'deleting a plan item deletes its notes');

delete from public.diary_entry where id = 'a6000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.note where diary_entry_id = 'a6000000-0000-4000-8000-000000000001'), 0,
  'deleting a diary entry deletes its notes');

select * from finish();
rollback;
