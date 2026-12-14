-- Notes on plan items. A note can now belong to one programme task (a plan item) as well as to an
-- organisation, contact or engagement, so context gathers where the work is. Rivet reads them
-- through get_record (the signed-in person's own access, as every other note).

alter table public.note add column programme_task_id uuid;
alter table public.note
  add constraint note_programme_task_fkey foreign key (tenant_id, programme_task_id)
  references public.programme_task (tenant_id, id) on delete cascade;
alter table public.note drop constraint note_check;
alter table public.note
  add constraint note_one_record check (
    num_nonnulls(organisation_id, contact_id, engagement_id, programme_task_id) = 1
  );
create index note_programme_task_idx on public.note (tenant_id, programme_task_id, created_at desc)
  where programme_task_id is not null;
comment on table public.note is
  'Notes on an organisation, contact, engagement or plan item. data_class: may be personal.';
