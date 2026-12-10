-- Assistant question log tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(9);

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

-- 1-2. Anyone signed in records their own question, viewers included (asking changes nothing).
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.assistant_question (id, tenant_id, question, answer, outcome)
  values ('a6000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'Viewer question', 'Answer', 'answered')$$,
  'a viewer can record their own question');
insert into public.assistant_question (id, tenant_id, question, outcome, created_by)
  values ('a6000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'Pretend', 'answered', 'aaaaaaaa-0000-4000-8000-000000000001');
select is((select created_by from public.assistant_question where id = 'a6000000-0000-4000-8000-000000000004'),
  'aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'a question is always recorded as the person who asked, whatever they send');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.assistant_question (id, tenant_id, question, outcome)
  values ('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Member question', 'answered');

-- 3-4. People see only their own questions; admins see everyone's in the tenant.
select is((select count(*)::int from public.assistant_question), 1, 'a member sees only their own questions');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.assistant_question), 3, 'an admin sees every question in the tenant');

-- 5-6. Append-only: even an admin can't edit or delete the record.
select throws_ok($$update public.assistant_question set answer = 'changed'$$, '42501', null, 'questions can''t be edited');
select throws_ok($$delete from public.assistant_question$$, '42501', null, 'questions can''t be deleted');

-- 7. Another tenant sees none of it and can't write into it.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.assistant_question), 0, 'another tenant sees no questions');

-- 8. Without two-factor sign-in, nothing.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'aal1');
select is((select count(*)::int from public.assistant_question), 0, 'no questions without two-factor sign-in');

-- 9. Each question is in the audit trail as a user action.
reset role;
select is((select source from public.audit_event where entity_type = 'assistant_question'
  and entity_id = 'a6000000-0000-4000-8000-000000000003'), 'user', 'asking is audited as the person who asked');

select * from finish();
rollback;
