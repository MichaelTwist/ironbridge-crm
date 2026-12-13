-- Ask conversations and proposed actions tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(18);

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

-- More fixtures (as the table owner): a contact, three diary entries in tenant A, one in tenant B.
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Example Engineering Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, email) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Sam', 'Example', 'sam@example.com');
insert into public.diary_entry (id, tenant_id, kind, title, starts_at, ends_at, contact_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Site visit', '2026-12-14 10:00+00', '2026-12-14 11:00+00', 'a3000000-0000-4000-8000-000000000001'),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'call', 'Catch-up call', '2026-12-14 14:00+00', null, null),
  ('a4000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Review', '2026-12-15 09:00+00', null, null);

-- The member starts a conversation and asks a question in it.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.assistant_conversation (id, tenant_id, title)
  values ('a7000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Clear Monday');
insert into public.assistant_question (id, tenant_id, conversation_id, question, outcome)
  values ('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'Clear Monday', 'answered');

-- 1. Proposals are recorded against the member's own question.
select lives_ok($$
  insert into public.assistant_action (id, tenant_id, conversation_id, question_id, kind, status, summary, diary_entry_id, before, after) values
  ('a8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'move_diary', 'proposed', 'Move Site visit', 'a4000000-0000-4000-8000-000000000001',
   (select jsonb_build_object('title', title, 'starts_at', starts_at, 'ends_at', ends_at, 'updated_at', updated_at) from public.diary_entry where id = 'a4000000-0000-4000-8000-000000000001'),
   '{"starts_at": "2026-12-17T10:00:00Z", "ends_at": "2026-12-17T11:00:00Z"}'),
  ('a8000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'cancel_diary', 'proposed', 'Cancel Catch-up call', 'a4000000-0000-4000-8000-000000000002',
   (select jsonb_build_object('title', title, 'starts_at', starts_at, 'updated_at', updated_at) from public.diary_entry where id = 'a4000000-0000-4000-8000-000000000002'), null),
  ('a8000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'move_diary', 'proposed', 'Move Review', 'a4000000-0000-4000-8000-000000000003',
   (select jsonb_build_object('title', title, 'starts_at', starts_at, 'updated_at', updated_at) from public.diary_entry where id = 'a4000000-0000-4000-8000-000000000003'),
   '{"starts_at": "2026-12-16T09:00:00Z"}')
$$, 'a member records proposals against their own question');

-- 2-3. An email is only ever a draft, and needs an address, subject and body.
select lives_ok($$
  insert into public.assistant_action (id, tenant_id, conversation_id, question_id, kind, status, summary, contact_id, email) values
  ('a8000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'email_draft', 'drafted', 'Email Sam Example', 'a3000000-0000-4000-8000-000000000001',
   '{"to_name": "Sam Example", "to_email": "sam@example.com", "subject": "Moving our site visit", "body": "Hello Sam"}')
$$, 'an email draft is recorded');
select throws_ok($$
  insert into public.assistant_action (tenant_id, conversation_id, question_id, kind, status, summary, email) values
  ('a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'email_draft', 'proposed', 'Email', '{"to_email": "sam@example.com", "subject": "s", "body": "b"}')
$$, '23514', null, 'an email can''t be a proposal waiting to be "applied": it is only a draft');

-- 4. A proposal can't be marked applied by hand: only by confirming it.
select throws_ok($$update public.assistant_action set status = 'applied' where id = 'a8000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'a proposal can''t be marked applied without confirming it');

-- 5. Nor edited after it was made.
select throws_ok($$update public.assistant_action set after = '{"starts_at": "2027-01-01T00:00:00Z"}' where id = 'a8000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'a proposal can''t be edited');

-- 6-7. Confirm moves the entry, and records who decided.
select is(public.assistant_apply('a8000000-0000-4000-8000-000000000001'), 'move_diary', 'confirming a move applies it');
select is((select starts_at from public.diary_entry where id = 'a4000000-0000-4000-8000-000000000001'),
  '2026-12-17 10:00+00'::timestamptz, 'the diary entry has moved');

-- 8. Confirming twice does nothing more.
select throws_ok($$select public.assistant_apply('a8000000-0000-4000-8000-000000000001')$$, 'P0001', null,
  'a proposal can only be confirmed once');

-- 9. Confirm cancels (deletes) an entry, and the proposal is kept with the entry's details.
select is(public.assistant_apply('a8000000-0000-4000-8000-000000000002'), 'cancel_diary', 'confirming a cancellation applies it');
select is((select status || ' ' || (before ->> 'title') from public.assistant_action where id = 'a8000000-0000-4000-8000-000000000002'),
  'applied Catch-up call', 'the cancelled entry is gone but the proposal keeps what it was');

-- 11. If the entry changed after the proposal, Confirm refuses.
update public.diary_entry set title = 'Review (moved by hand)' where id = 'a4000000-0000-4000-8000-000000000003';
select throws_ok($$select public.assistant_apply('a8000000-0000-4000-8000-000000000003')$$, 'P0001', null,
  'a proposal for an entry that has changed since is refused');

-- 12. Dismissing is allowed, and records the decision.
update public.assistant_action set status = 'dismissed' where id = 'a8000000-0000-4000-8000-000000000003';
select isnt((select decided_at from public.assistant_action where id = 'a8000000-0000-4000-8000-000000000003'), null,
  'dismissing records when it was decided');

-- 13. Proposals are never deleted.
select throws_ok($$delete from public.assistant_action$$, '42501', null, 'proposals can''t be deleted');

-- 14. Nobody else can confirm your proposals, not even an admin, though an admin can see them.
reset role;
insert into public.assistant_action (id, tenant_id, conversation_id, question_id, kind, status, summary, diary_entry_id, before, after, created_by)
  select 'a8000000-0000-4000-8000-000000000005', tenant_id, 'a7000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002',
   'move_diary', 'proposed', 'Move Review', id,
   jsonb_build_object('title', title, 'starts_at', starts_at, 'updated_at', updated_at),
   '{"starts_at": "2026-12-18T09:00:00Z"}', 'aaaaaaaa-0000-4000-8000-000000000002'
  from public.diary_entry where id = 'a4000000-0000-4000-8000-000000000003';
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.assistant_action), 5, 'an admin sees everyone''s proposals');
select throws_ok($$select public.assistant_apply('a8000000-0000-4000-8000-000000000005')$$, 'P0002', null,
  'only the person who asked can confirm');

-- 16. A viewer gets no proposals: they can't record one.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
insert into public.assistant_conversation (id, tenant_id, title)
  values ('a7000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'Viewer');
insert into public.assistant_question (id, tenant_id, conversation_id, question, outcome)
  values ('a6000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000003', 'Viewer', 'answered');
select throws_ok($$
  insert into public.assistant_action (tenant_id, conversation_id, question_id, kind, status, summary, diary_entry_id, before, after) values
  ('a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000003',
   'cancel_diary', 'proposed', 'Cancel', 'a4000000-0000-4000-8000-000000000003', '{"title": "Review", "starts_at": "2026-12-15T09:00:00Z", "updated_at": "2026-01-01T00:00:00Z"}', null)
$$, '42501', null, 'a viewer can''t record a proposal');

-- 17. You can't add a question to someone else's conversation.
select throws_ok($$insert into public.assistant_question (tenant_id, conversation_id, question, outcome)
  values ('a0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000002', 'Sneaky', 'answered')$$,
  '42501', null, 'questions go only into your own conversation');

-- 18. Another tenant sees no conversations or proposals.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.assistant_conversation) + (select count(*)::int from public.assistant_action), 0,
  'another tenant sees no conversations or proposals');

select * from finish();
rollback;
