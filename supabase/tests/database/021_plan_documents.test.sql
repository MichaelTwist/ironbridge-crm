-- Documents on plan items and their private storage (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(13);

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
grant execute on function pg_temp.affected(text) to authenticated;
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B job', 'b2000000-0000-4000-8000-000000000001');
insert into public.programme_task (id, tenant_id, engagement_id, name) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'Process mapping'),
  ('b5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'b4000000-0000-4000-8000-000000000001', 'B task');

-- 1. A member adds a document to a plan item: the file, then its record.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('plan-documents', 'a0000000-0000-4000-8000-000000000000/a5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000001')$$,
  'a member can upload a file into their own tenant''s folder');
select lives_ok($$insert into public.plan_document (tenant_id, programme_task_id, storage_path, file_name, content_type, size_bytes)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000/a5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000001', 'As-is process map.pdf', 'application/pdf', 1200)$$,
  'a member can record a document on a plan item');

-- 2. Files and records stay in their own tenant and plan item.
select throws_ok($$insert into storage.objects (bucket_id, name) values ('plan-documents', 'b0000000-0000-4000-8000-000000000000/b5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'a member can''t upload into another tenant''s folder');
select throws_ok($$insert into public.plan_document (tenant_id, programme_task_id, storage_path, file_name, content_type, size_bytes)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000/a5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000002', 'x.pdf', 'application/pdf', 10)$$,
  '23514', null, 'a document''s path must be in its own tenant''s folder');
select throws_ok($$insert into public.plan_document (tenant_id, programme_task_id, storage_path, file_name, content_type, size_bytes)
  values ('a0000000-0000-4000-8000-000000000000', 'b5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000/b5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000003', 'x.pdf', 'application/pdf', 10)$$,
  '23503', null, 'a document can''t point at another tenant''s plan item');
select throws_ok($$insert into public.plan_document (tenant_id, programme_task_id, storage_path, file_name, content_type, size_bytes)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000/a5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000004', 'huge.pdf', 'application/pdf', 26214401)$$,
  '23514', null, 'a document can''t be bigger than 25 MB');

-- 3. Documents are added or removed, never edited.
select is(pg_temp.affected($$update public.plan_document set file_name = 'Renamed.pdf'$$), 0,
  'nobody can edit a document record');

-- 4. A viewer can read and download but not add or remove.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.plan_document where programme_task_id = 'a5000000-0000-4000-8000-000000000001'), 1,
  'a viewer can see a plan item''s documents');
select is((select count(*)::int from storage.objects where bucket_id = 'plan-documents'), 1,
  'a viewer can read the files');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('plan-documents', 'a0000000-0000-4000-8000-000000000000/a5000000-0000-4000-8000-000000000001/a7000000-0000-4000-8000-000000000005')$$,
  '42501', null, 'a viewer can''t upload a file');
select is(pg_temp.affected($$delete from public.plan_document$$), 0,
  'a viewer can''t remove a document');

-- 5. Another tenant sees nothing.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.plan_document) + (select count(*)::int from storage.objects where bucket_id = 'plan-documents'), 0,
  'another tenant can''t see the documents or the files');

-- 6. Deleting the plan item removes its document records (the app removes the files first).
reset role;
delete from public.programme_task where id = 'a5000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.plan_document where programme_task_id = 'a5000000-0000-4000-8000-000000000001'), 0,
  'deleting a plan item deletes its document records');

select * from finish();
rollback;
