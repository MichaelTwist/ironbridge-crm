-- Meeting minutes from transcripts.
--
-- A writer adds a meeting's transcript to a diary entry (pasted, or uploaded as a .vtt or .txt
-- file). Rivet drafts minutes and actions from it. Nothing is filed until a person presses
-- Confirm, which runs public.confirm_meeting_minutes() as them: the minutes become a meeting note
-- on the diary entry (so they show on the linked company, contact and engagement), and each action
-- they kept becomes a diary task. Dismiss files nothing.
--
-- 1. "Don't record" on companies and engagements: a transcript can't be added for their meetings.
-- 2. meeting_transcript: the text, kept for 90 days and then deleted by a nightly job. The person
--    adding it confirms that everyone in the meeting knew it was being transcribed, and why. The
--    audit log records each transcript without its text, so the text really goes at 90 days.
-- 3. meeting_minutes: Rivet's draft and what a person decided: the ISO/IEC 42001 record of what
--    the AI suggested. Never deleted; the draft can't be edited after it is made.

-- 1. Don't record ---------------------------------------------------------------------------

alter table public.organisation add column no_recording boolean not null default false;
alter table public.engagement add column no_recording boolean not null default false;
comment on column public.organisation.no_recording is
  'The client has asked not to be recorded: no meeting transcripts for meetings linked to them.';
comment on column public.engagement.no_recording is
  'No meeting transcripts for meetings linked to this engagement (for example, the contract forbids recording).';

-- 2. Transcripts ----------------------------------------------------------------------------

create table public.meeting_transcript (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  diary_entry_id uuid not null,
  source text not null check (source in ('pasted', 'uploaded', 'teams')),
  file_name text check (char_length(file_name) <= 200),
  body text not null check (char_length(body) between 20 and 300000),
  -- The person adding it confirms everyone in the meeting was told. Recorded as theirs.
  people_told boolean not null check (people_told),
  -- Set by the database on insert (app.transcript_retention()), whatever the app sends.
  delete_after timestamptz not null default now() + interval '90 days',
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, diary_entry_id) references public.diary_entry (tenant_id, id)
    on delete cascade
);
create index meeting_transcript_entry_idx
  on public.meeting_transcript (tenant_id, diary_entry_id, created_at desc);
create index meeting_transcript_expiry_idx on public.meeting_transcript (delete_after);
comment on table public.meeting_transcript is
  'Meeting transcripts for drafting minutes. Deleted 90 days after they are added. data_class: personal (other people''s words).';

select app.apply_spine_rules('public.meeting_transcript', 'standard');

-- A transcript is never edited: it is added, used, and deleted.
drop policy meeting_transcript_update_own_tenant on public.meeting_transcript;
revoke update on public.meeting_transcript from authenticated;

-- How long transcripts are kept. One place to change it.
create function app.transcript_retention()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '90 days' $$;
grant execute on function app.transcript_retention() to authenticated, service_role;

-- On insert: set the deletion date, and refuse meetings linked to a "Don't record" company or
-- engagement (including the company of the linked contact).
create function app.check_meeting_transcript()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  blocked text;
begin
  new.delete_after := now() + app.transcript_retention();
  select coalesce(
           case when o.no_recording then o.name end,
           case when e.no_recording then e.ref || ' ' || e.title end,
           case when co.no_recording then co.name end)
    into blocked
  from public.diary_entry d
  left join public.organisation o on o.tenant_id = d.tenant_id and o.id = d.organisation_id
  left join public.engagement e on e.tenant_id = d.tenant_id and e.id = d.engagement_id
  left join public.contact c on c.tenant_id = d.tenant_id and c.id = d.contact_id
  left join public.organisation co on co.tenant_id = c.tenant_id and co.id = c.organisation_id
  where d.tenant_id = new.tenant_id and d.id = new.diary_entry_id;
  if blocked is not null then
    raise exception '% is marked "Don''t record", so a transcript can''t be added for this meeting', blocked
      using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger check_meeting_transcript before insert on public.meeting_transcript
  for each row execute function app.check_meeting_transcript();

-- Audit without the text. The audit log is permanent, so it must not hold a copy of a transcript
-- that is meant to be deleted. The same as app.write_audit(), minus the columns named.
create function app.write_audit_redacted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  src text := coalesce(nullif(current_setting('app.source', true), ''), 'user');
  hide text[] := tg_argv;
  rec_tenant uuid;
  rec_id uuid;
begin
  if auth.role() = 'authenticated' then
    src := 'user';
  end if;
  if tg_op = 'DELETE' then
    rec_tenant := old.tenant_id;
    rec_id := old.id;
  else
    rec_tenant := new.tenant_id;
    rec_id := new.id;
  end if;
  insert into public.audit_event
    (tenant_id, actor_id, source, action, entity_type, entity_id, before, after, reason)
  values (
    rec_tenant,
    auth.uid(),
    src,
    lower(tg_op),
    tg_table_name,
    rec_id,
    case when tg_op <> 'INSERT' then to_jsonb(old) - hide end,
    case when tg_op <> 'DELETE' then to_jsonb(new) - hide end,
    left(nullif(current_setting('app.reason', true), ''), 500)
  );
  return null;
end
$$;
revoke all on function app.write_audit_redacted() from public, anon, authenticated;

drop trigger write_audit on public.meeting_transcript;
create trigger write_audit after insert or update or delete on public.meeting_transcript
  for each row execute function app.write_audit_redacted('body');

-- The nightly clear-out. Runs as the database owner (no signed-in user), so it is recorded in the
-- audit log with source 'system'.
create function app.purge_expired_transcripts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform set_config('app.source', 'system', true);
  perform set_config('app.reason', 'Transcript retention period ended', true);
  delete from public.meeting_transcript where delete_after < now();
  get diagnostics n = row_count;
  return n;
end
$$;
revoke all on function app.purge_expired_transcripts() from public, anon, authenticated;

select cron.schedule('purge-meeting-transcripts', '20 2 * * *', 'select app.purge_expired_transcripts()');

-- 3. Minutes drafts and decisions -----------------------------------------------------------

create table public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  diary_entry_id uuid,
  transcript_id uuid,
  status text not null default 'proposed' check (status in ('proposed', 'confirmed', 'dismissed')),
  -- What Rivet drafted: { summary, decisions[], actions[] { text, owner, due_date, quote },
  -- unclear[] }. Kept as drafted, whatever the person then changed.
  draft jsonb not null check (draft ? 'summary' and char_length(draft::text) <= 60000),
  model text not null check (char_length(model) <= 100),
  input_tokens integer,
  output_tokens integer,
  -- What the person confirmed, and where it went.
  final_body text check (char_length(final_body) between 1 and 10000),
  note_id uuid,
  task_ids uuid[] not null default '{}',
  decided_at timestamptz,
  decided_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check ((status = 'proposed') = (decided_at is null)),
  check (status <> 'confirmed' or final_body is not null),
  -- The record of the draft stays if the meeting, transcript or note is later deleted.
  foreign key (tenant_id, diary_entry_id) references public.diary_entry (tenant_id, id)
    on delete set null (diary_entry_id),
  foreign key (tenant_id, transcript_id) references public.meeting_transcript (tenant_id, id)
    on delete set null (transcript_id),
  foreign key (tenant_id, note_id) references public.note (tenant_id, id)
    on delete set null (note_id)
);
create index meeting_minutes_entry_idx
  on public.meeting_minutes (tenant_id, diary_entry_id, created_at desc);
comment on table public.meeting_minutes is
  'Minutes drafted by Rivet from a transcript, and what a person decided (ISO 42001 record). data_class: personal.';

select app.apply_spine_rules('public.meeting_minutes', 'standard');

-- Drafts are made by the person who asked, and are never deleted.
drop policy meeting_minutes_insert_own_tenant on public.meeting_minutes;
create policy meeting_minutes_insert_own on public.meeting_minutes for insert to authenticated
  with check (
    tenant_id = (select app.tenant_id()) and (select app.can_write())
    and created_by = (select auth.uid()) and status = 'proposed' and decided_at is null
    and note_id is null and task_ids = '{}');
drop policy meeting_minutes_delete_own_tenant on public.meeting_minutes;
revoke delete on public.meeting_minutes from authenticated;

-- The draft itself never changes. A proposed draft can be decided once; after that only the
-- links can be cleared (when the meeting, transcript or note is deleted).
create function app.guard_meeting_minutes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  fixed text[] := array['transcript_id', 'diary_entry_id', 'note_id', 'status', 'final_body',
                        'task_ids', 'decided_at', 'decided_by', 'updated_at', 'updated_by'];
begin
  if (to_jsonb(new) - fixed) is distinct from (to_jsonb(old) - fixed) then
    raise exception 'A minutes draft can''t be changed once made' using errcode = 'check_violation';
  end if;
  if (new.transcript_id is not null and new.transcript_id is distinct from old.transcript_id)
     or (new.diary_entry_id is not null and new.diary_entry_id is distinct from old.diary_entry_id) then
    raise exception 'A minutes draft can''t be moved to another meeting' using errcode = 'check_violation';
  end if;
  if old.status <> 'proposed' then
    if (new.status, new.final_body, new.task_ids, new.decided_at, new.decided_by)
       is distinct from (old.status, old.final_body, old.task_ids, old.decided_at, old.decided_by)
       or (new.note_id is not null and new.note_id is distinct from old.note_id) then
      raise exception 'These minutes have already been decided' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end
$$;
create trigger guard_meeting_minutes before update on public.meeting_minutes
  for each row execute function app.guard_meeting_minutes();

-- Confirm: file the minutes as a meeting note, and each kept action as a diary task on its due
-- date (all day), linked to the same company, contact and engagement as the meeting. Runs as the
-- signed-in person, so their role, row-level security and the audit trail all apply.
-- p_actions: [{ "title": "...", "due_date": "YYYY-MM-DD" | null, "owner": "..." | null }]
create function public.confirm_meeting_minutes(p_id uuid, p_body text, p_actions jsonb default '[]')
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  m public.meeting_minutes;
  d public.diary_entry;
  v_note_id uuid;
  task_id uuid;
  tasks uuid[] := '{}';
  a jsonb;
  due date;
  v_title text;
  v_owner text;
begin
  if not (select app.can_write()) then
    raise exception 'Only admins and members can confirm minutes' using errcode = 'insufficient_privilege';
  end if;
  select * into m from public.meeting_minutes where id = p_id for update;
  if not found then
    raise exception 'Those minutes no longer exist' using errcode = 'no_data_found';
  end if;
  if m.status <> 'proposed' then
    raise exception 'These minutes have already been decided' using errcode = 'check_violation';
  end if;
  select * into d from public.diary_entry where id = m.diary_entry_id;
  if not found then
    raise exception 'The meeting has been deleted' using errcode = 'no_data_found';
  end if;
  if jsonb_typeof(coalesce(p_actions, '[]')) <> 'array' or jsonb_array_length(coalesce(p_actions, '[]')) > 25 then
    raise exception 'No more than 25 actions at once' using errcode = 'check_violation';
  end if;

  insert into public.note (tenant_id, body, diary_entry_id)
  values (m.tenant_id, btrim(p_body), d.id)
  returning id into v_note_id;

  for a in select * from jsonb_array_elements(coalesce(p_actions, '[]')) loop
    v_title := btrim(coalesce(a ->> 'title', ''));
    continue when v_title = '';
    v_owner := nullif(btrim(coalesce(a ->> 'owner', '')), '');
    due := coalesce(nullif(a ->> 'due_date', '')::date, (d.starts_at at time zone 'Europe/London')::date + 7);
    insert into public.diary_entry
      (tenant_id, kind, title, starts_at, all_day, details, organisation_id, contact_id, engagement_id)
    values (
      m.tenant_id, 'task', left(v_title, 200),
      (due::timestamp at time zone 'Europe/London'), true,
      left(concat_ws(E'\n', case when v_owner is not null then 'Owner: ' || v_owner end,
        format('From the minutes of "%s", %s.', d.title,
               to_char(d.starts_at at time zone 'Europe/London', 'FMDy FMDD FMMon YYYY'))), 4000),
      d.organisation_id, d.contact_id, d.engagement_id)
    returning id into task_id;
    tasks := tasks || task_id;
  end loop;

  update public.meeting_minutes
     set status = 'confirmed', final_body = btrim(p_body), note_id = v_note_id, task_ids = tasks,
         decided_at = now(), decided_by = auth.uid()
   where id = m.id;
  return v_note_id;
end
$$;
revoke all on function public.confirm_meeting_minutes(uuid, text, jsonb) from public, anon;
grant execute on function public.confirm_meeting_minutes(uuid, text, jsonb) to authenticated;

create function public.dismiss_meeting_minutes(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.meeting_minutes
     set status = 'dismissed', decided_at = now(), decided_by = auth.uid()
   where id = p_id and status = 'proposed';
  if not found then
    raise exception 'Those minutes are no longer waiting for a decision' using errcode = 'no_data_found';
  end if;
end
$$;
revoke all on function public.dismiss_meeting_minutes(uuid) from public, anon;
grant execute on function public.dismiss_meeting_minutes(uuid) to authenticated;
