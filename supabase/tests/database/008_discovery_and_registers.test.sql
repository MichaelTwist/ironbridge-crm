-- Discovery and client registers tests (run with: supabase test db). Rolled back at the end. Fictional data only.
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
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001');

-- 1. Every tenant starts with the question bank.
select is((select count(*)::int from public.discovery_question where tenant_id = 'a0000000-0000-4000-8000-000000000000'), 17,
  'a new tenant starts with 17 discovery questions (15 plus two on AI governance)');

-- 2. Only an admin edits the bank.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.discovery_question set body = 'Hack'$$), 0, 'a member cannot edit the questions');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.discovery_question set guidance = 'New guide' where category = 'ai' and sort_order = 1$$), 1,
  'an admin can edit a question');

-- 3. A member runs a session and scores answers 0 to 4.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.discovery_session (id, tenant_id, organisation_id, held_on)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', '2026-12-01')$$,
  'a member can start a discovery session');
select lives_ok($$insert into public.discovery_answer (tenant_id, session_id, question_id, category, body, score)
  select 'a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', id, category, body, 3
  from public.discovery_question where category = 'process' and sort_order = 1$$,
  'a member can score an answer');
select throws_ok($$update public.discovery_answer set score = 5$$, '23514', null, 'a score above 4 is refused');

-- 4. Retiring a question keeps the answer's wording.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
delete from public.discovery_question where category = 'process' and sort_order = 1;
select is((select count(*)::int from public.discovery_answer where question_id is null and score = 3), 1,
  'an answer survives its question being removed');

-- 5. Registers: a member adds rows; a viewer cannot; values are checked.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.client_process (id, tenant_id, organisation_id, name, hours_per_month, cost_per_hour_gbp, waste_percent)
  values ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Invoicing', 40, 25, 30)$$,
  'a member can add a process');
select lives_ok($$insert into public.ai_opportunity (id, tenant_id, organisation_id, process_id, title, value_gbp_year, effort, risk)
  values ('a7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', 'Read supplier invoices', 6000, 2, 2)$$,
  'a member can add an AI opportunity linked to a process');
select throws_ok($$insert into public.client_compliance_item (tenant_id, organisation_id, title, rag)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Bad', 'purple')$$,
  '23514', null, 'a compliance rating must be red, amber or green');
select lives_ok($$insert into public.trial_result (tenant_id, organisation_id, opportunity_id, title, measured_on, hours_saved_month, gbp_saved_month, decision)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001',
    'Invoice reader trial', '2026-12-10', 12, 300, 'embed')$$,
  'a member can record a trial result');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.client_process (tenant_id, organisation_id, name)
  values ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Viewer process')$$,
  '42501', null, 'a viewer cannot add to a register');

-- 6. Another tenant sees nothing of A's, and cannot point at A's records.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.discovery_session) + (select count(*)::int from public.client_process)
  + (select count(*)::int from public.ai_opportunity) + (select count(*)::int from public.trial_result), 0,
  'another tenant sees none of A''s discovery or registers');
select throws_ok($$insert into public.ai_opportunity (tenant_id, organisation_id, process_id, title)
  values ('b0000000-0000-4000-8000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'Sneaky')$$,
  '23503', null, 'an idea cannot link to another tenant''s process');

select * from finish();
rollback;
