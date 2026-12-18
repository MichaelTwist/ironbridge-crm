-- Documents on plan items, kept in the CRM's own private storage (Mike's choice, 14 Dec 2026).
-- Each file lives in the private bucket "plan-documents" at <tenant id>/<plan item id>/<file id>,
-- and a plan_document row records its name, type and size. Both sit behind the same rules as the
-- plan: Delivery readers can list and download, Delivery writers can add and remove. Nobody can
-- change a file once it is up (upload a new one instead), and there are no public links: the app
-- hands out short-lived signed download links after the database has checked the reader.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'plan-documents', 'plan-documents', false, 26214400,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-visio.drawing',
    'application/vnd.visio',
    'application/vnd.ms-outlook',
    'message/rfc822',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'application/zip'
  ]
)
on conflict (id) do nothing;

create table public.plan_document (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  programme_task_id uuid not null,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  content_type text not null check (char_length(content_type) between 1 and 200),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, programme_task_id) references public.programme_task (tenant_id, id) on delete cascade,
  -- The file must sit in this tenant's and this plan item's folder.
  constraint plan_document_path check (
    storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$'
    and split_part(storage_path, '/', 1) = tenant_id::text
    and split_part(storage_path, '/', 2) = programme_task_id::text
  )
);
create index plan_document_task_idx on public.plan_document (tenant_id, programme_task_id, created_at desc);
comment on table public.plan_document is
  'Documents attached to a plan item; the file itself is in storage bucket plan-documents. data_class: may be personal or client confidential.';
select app.apply_spine_rules('public.plan_document', 'standard');
-- A document is added or removed, never edited.
drop policy plan_document_update_own_tenant on public.plan_document;
select app.apply_module_rules('public.plan_document', 'delivery', true);

-- The files themselves: first folder is the tenant, and the plan's module rules apply.
create policy plan_documents_read on storage.objects for select to authenticated
  using (
    bucket_id = 'plan-documents'
    and (storage.foldername(name))[1] = (select app.tenant_id())::text
    and (select app.can_read('delivery'))
  );
create policy plan_documents_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'plan-documents'
    and (storage.foldername(name))[1] = (select app.tenant_id())::text
    and (select app.can_write('delivery'))
  );
create policy plan_documents_remove on storage.objects for delete to authenticated
  using (
    bucket_id = 'plan-documents'
    and (storage.foldername(name))[1] = (select app.tenant_id())::text
    and (select app.can_write('delivery'))
  );
