-- Slice 1 CRM records: organisations, contacts, engagements, diary entries and notes
-- (CRM-REQ-001 §2 and §6). Every foreign key to a tenant-scoped table includes tenant_id, so a
-- row can never point at another tenant's record. Free text has length limits.

create table public.organisation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null check (char_length(name) between 1 and 200),
  kind text not null default 'prospect'
    check (kind in ('client', 'prospect', 'partner', 'supplier', 'other')),
  website text check (website ~ '^https?://' and char_length(website) <= 500),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  address text check (char_length(address) <= 500),
  postcode text check (char_length(postcode) <= 12),
  company_number text check (company_number ~ '^[A-Z0-9]{8}$'),
  sector text check (char_length(sector) <= 100),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id)
);
create index organisation_name_idx on public.organisation (tenant_id, lower(name));
comment on table public.organisation is 'Clients, prospects, partners and suppliers.';

create table public.contact (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid,
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  job_title text check (char_length(job_title) <= 150),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  mobile text check (char_length(mobile) <= 40),
  linkedin_url text check (linkedin_url ~ '^https://([a-z]+\.)?linkedin\.com/' and char_length(linkedin_url) <= 300),
  source text check (char_length(source) <= 150),
  -- UK GDPR: why we hold this person's details, and whether they asked not to be contacted.
  lawful_basis text not null default 'legitimate_interests'
    check (lawful_basis in ('legitimate_interests', 'contract', 'consent')),
  consent_note text check (char_length(consent_note) <= 500),
  do_not_contact boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id)
);
create index contact_org_idx on public.contact (tenant_id, organisation_id);
create index contact_name_idx on public.contact (tenant_id, lower(last_name), lower(first_name));
comment on table public.contact is 'People we deal with. data_class: personal.';

create table public.engagement (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  ref text not null check (ref ~ '^ENG-[0-9]{4}-[0-9]{3}$'),
  title text not null check (char_length(title) between 1 and 200),
  organisation_id uuid not null,
  lead_contact_id uuid,
  status text not null default 'proposed'
    check (status in ('proposed', 'active', 'on_hold', 'closed')),
  start_date date,
  end_date date,
  value_gbp numeric(12, 2) check (value_gbp >= 0),
  summary text check (char_length(summary) <= 4000),
  folder_url text check (folder_url ~ '^https://' and char_length(folder_url) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, ref),
  check (end_date is null or start_date is null or end_date >= start_date),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, lead_contact_id) references public.contact (tenant_id, id)
);
create index engagement_org_idx on public.engagement (tenant_id, organisation_id);
comment on table public.engagement is
  'A piece of client work, numbered ENG-YYYY-NNN to match the 07 Clients folders.';

-- Numbers a new engagement ENG-<year>-<next> when no ref is given. The advisory lock makes two
-- engagements created at the same moment take different numbers. A ref can't be changed later,
-- because the client folder is named after it.
create function app.engagement_ref()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  yr text := to_char(coalesce(new.start_date, current_date), 'YYYY');
  next_no int;
begin
  if tg_op = 'UPDATE' then
    if new.ref is distinct from old.ref then
      raise exception 'an engagement number can''t be changed' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.ref is null then
    perform pg_advisory_xact_lock(hashtext('engagement_ref:' || new.tenant_id::text || ':' || yr));
    select coalesce(max(substring(e.ref from 10 for 3)::int), 0) + 1 into next_no
      from public.engagement e
      where e.tenant_id = new.tenant_id and e.ref like 'ENG-' || yr || '-%';
    if next_no > 999 then
      raise exception 'no engagement numbers left for %', yr using errcode = '23514';
    end if;
    new.ref := 'ENG-' || yr || '-' || lpad(next_no::text, 3, '0');
  end if;
  return new;
end
$$;
-- "aaa_" so it runs before the table's other insert triggers (alphabetical order).
create trigger aaa_engagement_ref before insert or update on public.engagement
  for each row execute function app.engagement_ref();

create table public.engagement_contact (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  contact_id uuid not null,
  role text check (char_length(role) <= 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, engagement_id, contact_id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade,
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete cascade
);
comment on table public.engagement_contact is 'Who is involved in an engagement, and how.';

create table public.diary_entry (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  kind text not null check (kind in ('meeting', 'call', 'task', 'deadline')),
  title text not null check (char_length(title) between 1 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  location text check (char_length(location) <= 300),
  details text check (char_length(details) <= 4000),
  done_at timestamptz,
  organisation_id uuid,
  contact_id uuid,
  engagement_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check (ends_at is null or ends_at >= starts_at),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id)
);
create index diary_entry_when_idx on public.diary_entry (tenant_id, starts_at);
comment on table public.diary_entry is 'Meetings, calls, tasks and deadlines. Times are stored in UTC.';

create table public.note (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  body text not null check (char_length(body) between 1 and 10000),
  organisation_id uuid,
  contact_id uuid,
  engagement_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  -- A note belongs to exactly one record.
  check (num_nonnulls(organisation_id, contact_id, engagement_id) = 1),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade
);
create index note_record_idx on public.note (tenant_id, organisation_id, contact_id, engagement_id);
comment on table public.note is 'Notes on an organisation, contact or engagement. data_class: may be personal.';

select app.apply_spine_rules('public.organisation', 'standard');
select app.apply_spine_rules('public.contact', 'standard');
select app.apply_spine_rules('public.engagement', 'standard');
select app.apply_spine_rules('public.engagement_contact', 'standard');
select app.apply_spine_rules('public.diary_entry', 'standard');
select app.apply_spine_rules('public.note', 'standard');
