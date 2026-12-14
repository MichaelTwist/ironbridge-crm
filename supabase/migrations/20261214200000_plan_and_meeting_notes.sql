-- Notes on plan items and on diary entries (meeting notes). A note can now belong to one
-- programme task (a plan item) or one diary entry, as well as to an organisation, contact or
-- engagement. A meeting note is written once, on the diary entry, and the app shows it on the
-- company, contact and engagement that entry is linked to (no copies to keep in step). Rivet reads
-- them through get_record, with the signed-in person's own access, as every other note.

alter table public.note add column programme_task_id uuid;
alter table public.note add column diary_entry_id uuid;
alter table public.note
  add constraint note_programme_task_fkey foreign key (tenant_id, programme_task_id)
  references public.programme_task (tenant_id, id) on delete cascade;
alter table public.note
  add constraint note_diary_entry_fkey foreign key (tenant_id, diary_entry_id)
  references public.diary_entry (tenant_id, id) on delete cascade;
alter table public.note drop constraint note_check;
alter table public.note
  add constraint note_one_record check (
    num_nonnulls(organisation_id, contact_id, engagement_id, programme_task_id, diary_entry_id) = 1
  );
create index note_programme_task_idx on public.note (tenant_id, programme_task_id, created_at desc)
  where programme_task_id is not null;
create index note_diary_entry_idx on public.note (tenant_id, diary_entry_id, created_at desc)
  where diary_entry_id is not null;
comment on table public.note is
  'Notes on an organisation, contact, engagement, plan item or diary entry. data_class: may be personal.';
