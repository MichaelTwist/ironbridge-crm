-- Meeting transcripts and minutes (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(24);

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

insert into public.organisation (id, tenant_id, name, no_recording) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd', false),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Private Client Ltd', true);
insert into public.contact (id, tenant_id, first_name, last_name, organisation_id) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Sam', 'Example', 'a2000000-0000-4000-8000-000000000001'),
  ('a3000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Pat', 'Example', 'a2000000-0000-4000-8000-000000000002');
insert into public.engagement (id, tenant_id, title, organisation_id, no_recording) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001', false),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Confidential job', 'a2000000-0000-4000-8000-000000000001', true);
insert into public.diary_entry (id, tenant_id, kind, title, starts_at, organisation_id, contact_id, engagement_id) values
  ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Workshop', '2027-01-12 10:00+00', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001'),
  ('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Private call', '2027-01-13 10:00+00', 'a2000000-0000-4000-8000-000000000002', null, null),
  ('a6000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'meeting', 'Contract review', '2027-01-14 10:00+00', null, null, 'a4000000-0000-4000-8000-000000000002'),
  ('a6000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'call', 'Call with Pat', '2027-01-15 10:00+00', null, 'a3000000-0000-4000-8000-000000000002', null);

-- Transcripts -----------------------------------------------------------------------------
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.meeting_transcript (id, tenant_id, diary_entry_id, source, body, people_told, delete_after)
  values ('a7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'pasted',
          'Sam: We agreed to map the order process first. Mike: I will send the plan by Friday.', true, '2099-01-01')$$,
  'a member can add a transcript to a meeting');
select ok((select delete_after between now() + interval '89 days' and now() + interval '91 days'
           from public.meeting_transcript where id = 'a7000000-0000-4000-8000-000000000001'),
  'the deletion date is set by the database to 90 days, whatever the app sends');
select throws_ok($$insert into public.meeting_transcript (tenant_id, diary_entry_id, source, body, people_told)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'pasted', 'Long enough transcript text here.', false)$$,
  '23514', null, 'a transcript needs confirmation that everyone was told');
select throws_like($$insert into public.meeting_transcript (tenant_id, diary_entry_id, source, body, people_told)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000002', 'pasted', 'Long enough transcript text here.', true)$$,
  '%Private Client Ltd is marked "Don''t record"%', 'no transcript for a meeting with a "Don''t record" company');
select throws_like($$insert into public.meeting_transcript (tenant_id, diary_entry_id, source, body, people_told)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000003', 'pasted', 'Long enough transcript text here.', true)$$,
  '%Confidential job is marked "Don''t record"%', 'no transcript for a meeting on a "Don''t record" engagement');
select throws_like($$insert into public.meeting_transcript (tenant_id, diary_entry_id, source, body, people_told)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000004', 'pasted', 'Long enough transcript text here.', true)$$,
  '%Private Client Ltd%', 'no transcript for a call with a contact whose company is "Don''t record"');
select throws_ok($$update public.meeting_transcript set body = 'Changed text, long enough to pass.'
  where id = 'a7000000-0000-4000-8000-000000000001'$$, '42501', null, 'a transcript is never edited');
reset role;
select is((select count(*)::int from public.audit_event
           where entity_type = 'meeting_transcript' and entity_id = 'a7000000-0000-4000-8000-000000000001'
             and (after ? 'body' or before ? 'body')), 0,
  'the audit log records the transcript without its text');
select is((select count(*)::int from public.audit_event
           where entity_type = 'meeting_transcript' and entity_id = 'a7000000-0000-4000-8000-000000000001'
             and action = 'insert' and actor_id = 'aaaaaaaa-0000-4000-8000-000000000002'
             and (after ->> 'people_told')::boolean), 1,
  'the audit log records who confirmed everyone was told');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.meeting_transcript (tenant_id, diary_entry_id, source, body, people_told)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'pasted', 'Long enough transcript text here.', true)$$,
  '42501', null, 'a viewer can''t add a transcript');

reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.meeting_transcript), 0, 'another tenant can''t see the transcript');

-- Minutes ---------------------------------------------------------------------------------
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.meeting_minutes (id, tenant_id, diary_entry_id, transcript_id, draft, model)
  values ('a8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001',
          'a7000000-0000-4000-8000-000000000001', '{"summary":"Agreed to map the order process first.","decisions":[],"actions":[]}', 'claude-opus-5-5'),
         ('a8000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001',
          'a7000000-0000-4000-8000-000000000001', '{"summary":"Second try.","decisions":[],"actions":[]}', 'claude-opus-5-5')$$,
  'a member can save a minutes draft');
select throws_ok($$insert into public.meeting_minutes (tenant_id, diary_entry_id, draft, model, status, decided_at, final_body)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', '{"summary":"x"}', 'claude-opus-5-5', 'confirmed', now(), 'x')$$,
  '42501', null, 'a draft can''t be saved as already confirmed');
select throws_like($$update public.meeting_minutes set draft = '{"summary":"Rewritten"}' where id = 'a8000000-0000-4000-8000-000000000001'$$,
  '%can''t be changed once made%', 'the draft itself can''t be edited');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$select public.confirm_meeting_minutes('a8000000-0000-4000-8000-000000000001', 'Minutes', '[]')$$,
  '42501', null, 'a viewer can''t confirm minutes');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select isnt(public.confirm_meeting_minutes('a8000000-0000-4000-8000-000000000001',
  E'Summary\nAgreed to map the order process first.',
  '[{"title":"Send the plan","owner":"Mike","due_date":"2027-01-15"},{"title":"Book the follow-up"},{"title":"  "}]'), null,
  'a member confirms the minutes');
select is((select n.body from public.note n join public.meeting_minutes m on m.note_id = n.id
           where m.id = 'a8000000-0000-4000-8000-000000000001' and n.diary_entry_id = 'a6000000-0000-4000-8000-000000000001'),
  E'Summary\nAgreed to map the order process first.', 'the minutes are filed as a note on the meeting');
select is((select count(*)::int from public.note n join public.diary_entry d on d.id = n.diary_entry_id
           where d.organisation_id = 'a2000000-0000-4000-8000-000000000001'), 1,
  'the minutes show on the company the meeting is linked to');
select results_eq($$select title, starts_at, all_day, organisation_id, contact_id, engagement_id, details
  from public.diary_entry where kind = 'task' order by title$$,
  $$values ('Book the follow-up'::text, '2027-01-19 00:00+00'::timestamptz, true, 'a2000000-0000-4000-8000-000000000001'::uuid,
            'a3000000-0000-4000-8000-000000000001'::uuid, 'a4000000-0000-4000-8000-000000000001'::uuid,
            'From the minutes of "Workshop", Tue 12 Jan 2027.'::text),
           ('Send the plan', '2027-01-15 00:00+00', true, 'a2000000-0000-4000-8000-000000000001',
            'a3000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001',
            E'Owner: Mike\nFrom the minutes of "Workshop", Tue 12 Jan 2027.')$$,
  'each kept action becomes an all-day diary task on the same records (a week after the meeting if no date), blank ones skipped');
select throws_like($$select public.confirm_meeting_minutes('a8000000-0000-4000-8000-000000000001', 'Again', '[]')$$,
  '%already been decided%', 'minutes can be confirmed only once');
select lives_ok($$select public.dismiss_meeting_minutes('a8000000-0000-4000-8000-000000000002')$$,
  'a member can dismiss a draft');
select throws_ok($$delete from public.meeting_minutes$$, '42501', null, 'minutes records are never deleted');

-- The nightly clear-out ---------------------------------------------------------------------
reset role;
update public.meeting_transcript set delete_after = now() - interval '1 minute'
 where id = 'a7000000-0000-4000-8000-000000000001';
select is(app.purge_expired_transcripts(), 1, 'expired transcripts are deleted');
select is((select count(*)::int from public.meeting_minutes
           where transcript_id is null and id in ('a8000000-0000-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000002')), 2,
  'the minutes record stays when its transcript goes');

select * from finish();
rollback;
