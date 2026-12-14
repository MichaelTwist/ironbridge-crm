-- Ask becomes a conversation that can propose changes.
--
-- 1. assistant_conversation: a thread of questions. Each new question in it is sent to Claude
--    with the earlier questions and answers, so follow-ups ("move those to Thursday") work.
-- 2. assistant_action: what the assistant PROPOSED. It never changes a record itself. A proposal
--    to move or cancel a diary entry only happens when the person who asked presses Confirm,
--    which runs public.assistant_apply() as them (their role and row-level security apply, and
--    the diary change is audited as theirs). An email is only ever a draft: the CRM sends nothing;
--    the person opens it in their own email app and presses Send themselves.
--
-- Both are kept as the ISO/IEC 42001 record of what the AI suggested and what a person decided.
-- People see their own; admins see everyone's in the tenant. Nothing here is ever deleted.

-- 1. Conversations --------------------------------------------------------------------------

create table public.assistant_conversation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  -- The first question, shortened, so the list of conversations is readable.
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id)
);
create index assistant_conversation_user_idx
  on public.assistant_conversation (tenant_id, created_by, created_at desc);
comment on table public.assistant_conversation is
  'Ask conversations: a thread of questions to the CRM assistant (ISO 42001 record). data_class: personal.';

select app.apply_spine_rules('public.assistant_conversation', 'append_only');

drop policy assistant_conversation_select_own_tenant on public.assistant_conversation;
create policy assistant_conversation_select_own on public.assistant_conversation for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and (created_by = (select auth.uid()) or (select app.is_admin())));
create policy assistant_conversation_insert_own on public.assistant_conversation for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and created_by = (select auth.uid()));

-- Each question belongs to a conversation (questions asked before this change have none and
-- are shown as one-question conversations).
alter table public.assistant_question add column conversation_id uuid;
alter table public.assistant_question
  add constraint assistant_question_tenant_id_conversation_id_fkey
  foreign key (tenant_id, conversation_id) references public.assistant_conversation (tenant_id, id);
create index assistant_question_conversation_idx
  on public.assistant_question (tenant_id, conversation_id, created_at);

-- You can only add questions to your own conversation.
drop policy assistant_question_insert_own on public.assistant_question;
create policy assistant_question_insert_own on public.assistant_question for insert to authenticated
  with check (
    tenant_id = (select app.tenant_id()) and created_by = (select auth.uid())
    and (conversation_id is null or exists (
      select 1 from public.assistant_conversation c
      where c.id = conversation_id and c.tenant_id = assistant_question.tenant_id
        and c.created_by = (select auth.uid()))));

-- 2. Proposed actions -----------------------------------------------------------------------

create table public.assistant_action (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  conversation_id uuid not null,
  question_id uuid not null,
  kind text not null check (kind in ('move_diary', 'cancel_diary', 'email_draft')),
  -- move and cancel wait for a person; an email draft is only ever a draft.
  status text not null check (status in ('proposed', 'applied', 'dismissed', 'drafted')),
  -- One line for the person, written by the CRM (not the model), e.g.
  -- "Move "Site visit" from Mon 14 Dec 10:00 to Thu 17 Dec 10:00".
  summary text not null check (char_length(summary) between 1 and 400),
  reason text check (char_length(reason) <= 500),
  diary_entry_id uuid,
  contact_id uuid,
  -- The diary entry as it was when proposed (title, starts_at, ends_at, updated_at). Confirm
  -- refuses if the entry has changed since, and a cancelled entry can be put back from this.
  before jsonb,
  -- For a move: { "starts_at": ..., "ends_at": ... } (UTC).
  after jsonb,
  -- For an email draft: { "to_name", "to_email", "subject", "body" }. The address comes from the
  -- contact record, never from the model.
  email jsonb,
  decided_at timestamptz,
  decided_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check ((kind = 'email_draft') = (status = 'drafted')),
  check (kind = 'email_draft' or (before ?& array['title', 'starts_at', 'updated_at'])),
  check (kind <> 'move_diary' or (after ? 'starts_at')),
  check (kind <> 'email_draft' or (email ? 'to_email' and email ? 'subject' and email ? 'body')),
  check (char_length(email::text) <= 12000),
  foreign key (tenant_id, conversation_id) references public.assistant_conversation (tenant_id, id),
  foreign key (tenant_id, question_id) references public.assistant_question (tenant_id, id),
  -- If the diary entry or contact is later deleted, the record of the proposal stays.
  foreign key (tenant_id, diary_entry_id) references public.diary_entry (tenant_id, id)
    on delete set null (diary_entry_id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id)
    on delete set null (contact_id)
);
create index assistant_action_question_idx on public.assistant_action (tenant_id, question_id);
create index assistant_action_conversation_idx on public.assistant_action (tenant_id, conversation_id);
comment on table public.assistant_action is
  'Changes and email drafts proposed by the CRM assistant, and what a person decided (ISO 42001 record). data_class: personal.';

-- 'standard' gives writers insert and update; the policies and guard below narrow that.
select app.apply_spine_rules('public.assistant_action', 'standard');

drop policy assistant_action_select_own_tenant on public.assistant_action;
create policy assistant_action_select_own on public.assistant_action for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and (created_by = (select auth.uid()) or (select app.is_admin())));

-- Only writers get proposals (a viewer's Ask stays read-only), and only on their own question.
drop policy assistant_action_insert_own_tenant on public.assistant_action;
create policy assistant_action_insert_own on public.assistant_action for insert to authenticated
  with check (
    tenant_id = (select app.tenant_id()) and (select app.can_write())
    and created_by = (select auth.uid())
    and exists (select 1 from public.assistant_question q
                where q.id = question_id and q.tenant_id = assistant_action.tenant_id
                  and q.created_by = (select auth.uid()) and q.conversation_id = assistant_action.conversation_id));

-- Only the person who asked decides on their proposals.
drop policy assistant_action_update_own_tenant on public.assistant_action;
create policy assistant_action_update_own on public.assistant_action for update to authenticated
  using (tenant_id = (select app.tenant_id()) and (select app.can_write())
         and created_by = (select auth.uid()))
  with check (tenant_id = (select app.tenant_id()) and (select app.can_write())
              and created_by = (select auth.uid()));

-- Never deleted.
drop policy assistant_action_delete_own_tenant on public.assistant_action;
revoke delete on public.assistant_action from authenticated;

-- A proposal is fixed once made. The only change is its decision: proposed -> dismissed, or
-- proposed -> applied (and that only from inside public.assistant_apply()). When the diary entry
-- or contact is deleted later, the database may clear the link to it.
create function app.guard_assistant_action()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'assistant proposals are kept: they can''t be deleted' using errcode = 'P0001';
  end if;
  -- A deleted diary entry or contact clears its link; nothing else may change with it.
  if (new.diary_entry_id is null and old.diary_entry_id is not null)
     or (new.contact_id is null and old.contact_id is not null) then
    if (new.kind, new.status, new.summary, new.reason, new.before, new.after, new.email,
        new.decided_at, new.decided_by)
       is not distinct from
       (old.kind, old.status, old.summary, old.reason, old.before, old.after, old.email,
        old.decided_at, old.decided_by) then
      return new;
    end if;
  end if;
  if (new.kind, new.summary, new.reason, new.before, new.after, new.email, new.question_id,
      new.conversation_id, new.diary_entry_id, new.contact_id)
     is distinct from
     (old.kind, old.summary, old.reason, old.before, old.after, old.email, old.question_id,
      old.conversation_id, old.diary_entry_id, old.contact_id) then
    raise exception 'a proposal can''t be edited, only confirmed or dismissed' using errcode = 'P0001';
  end if;
  if old.status <> 'proposed' or new.status not in ('applied', 'dismissed') then
    raise exception 'this proposal has already been decided' using errcode = 'P0001';
  end if;
  if new.status = 'applied'
     and coalesce(current_setting('app.assistant_apply', true), '') <> old.id::text then
    raise exception 'a proposal is applied only by confirming it' using errcode = 'P0001';
  end if;
  new.decided_at := now();
  new.decided_by := auth.uid();
  return new;
end
$$;
create trigger guard_assistant_action before update or delete on public.assistant_action
  for each row execute function app.guard_assistant_action();

-- Confirm: makes the proposed diary change as the person confirming, in one transaction.
-- SECURITY INVOKER, so their role and row-level security decide whether it may happen, and the
-- write_audit trigger records it as theirs.
create function public.assistant_apply(p_action uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  a public.assistant_action;
  n int;
begin
  select * into a from public.assistant_action where id = p_action for update;
  if not found or a.created_by is distinct from auth.uid() then
    raise exception 'That proposal isn''t yours or no longer exists' using errcode = 'P0002';
  end if;
  if a.status <> 'proposed' then
    raise exception 'That proposal has already been %', a.status using errcode = 'P0001';
  end if;
  if a.created_at < now() - interval '24 hours' then
    raise exception 'That proposal is more than a day old. Ask again so it uses the diary as it is now'
      using errcode = 'P0001';
  end if;
  if a.diary_entry_id is null then
    raise exception 'That diary entry no longer exists' using errcode = 'P0001';
  end if;

  if a.kind = 'move_diary' then
    update public.diary_entry
       set starts_at = (a.after ->> 'starts_at')::timestamptz,
           ends_at = (a.after ->> 'ends_at')::timestamptz
     where id = a.diary_entry_id
       and updated_at = (a.before ->> 'updated_at')::timestamptz
       and title = a.before ->> 'title'
       and starts_at = (a.before ->> 'starts_at')::timestamptz;
  elsif a.kind = 'cancel_diary' then
    delete from public.diary_entry
     where id = a.diary_entry_id
       and updated_at = (a.before ->> 'updated_at')::timestamptz
       and title = a.before ->> 'title'
       and starts_at = (a.before ->> 'starts_at')::timestamptz;
  else
    raise exception 'Email drafts are sent from your own email app' using errcode = 'P0001';
  end if;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'That diary entry has changed since this was proposed, or you can''t change it. Ask again'
      using errcode = 'P0001';
  end if;

  perform set_config('app.assistant_apply', a.id::text, true);
  update public.assistant_action set status = 'applied' where id = a.id;
  perform set_config('app.assistant_apply', '', true);
  return a.kind;
end
$$;
revoke all on function public.assistant_apply(uuid) from public, anon;
grant execute on function public.assistant_apply(uuid) to authenticated;
