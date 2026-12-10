-- Engagement programmes (Gantt): tasks and milestones, finish-to-start links, and the tenant's
-- non-working days. Dates are not stored: lib/programme.ts schedules them from durations and
-- links every time, so the chart, the weekly report and any export always agree.

create table public.programme_task (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  duration_days integer not null default 1 check (duration_days between 0 and 1000),
  start_no_earlier_than date,
  percent_complete integer not null default 0 check (percent_complete between 0 and 100),
  owner_id uuid,
  sort_order integer not null default 0,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, engagement_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade,
  foreign key (tenant_id, owner_id) references public.app_user (tenant_id, id)
);
create index programme_task_engagement_idx on public.programme_task (tenant_id, engagement_id, sort_order);
comment on table public.programme_task is 'Tasks and milestones (duration 0) in an engagement programme.';
select app.apply_spine_rules('public.programme_task', 'standard');

-- A link always joins two tasks of the same engagement (the composite keys make sure of it).
create table public.programme_link (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  predecessor_id uuid not null,
  successor_id uuid not null,
  lag_days integer not null default 0 check (lag_days between 0 and 365),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (predecessor_id, successor_id),
  check (predecessor_id <> successor_id),
  foreign key (tenant_id, engagement_id, predecessor_id)
    references public.programme_task (tenant_id, engagement_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id, successor_id)
    references public.programme_task (tenant_id, engagement_id, id) on delete cascade
);
create index programme_link_engagement_idx on public.programme_link (tenant_id, engagement_id);
comment on table public.programme_link is 'Finish-to-start links between programme tasks.';
select app.apply_spine_rules('public.programme_link', 'standard');

-- Bank holidays and closures. Everyone reads them; admins change them.
create table public.non_working_day (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  day date not null,
  name text not null check (char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, day)
);
comment on table public.non_working_day is 'Bank holidays and closures, skipped by programmes.';
select app.apply_spine_rules('public.non_working_day', 'admin');

-- England and Wales bank holidays (gov.uk) for every tenant that exists now.
select set_config('app.source', 'system', true);
insert into public.non_working_day (tenant_id, day, name)
select t.id, h.day::date, h.name
from public.tenant t
cross join (values
  ('2026-01-01', 'New Year''s Day'), ('2026-04-03', 'Good Friday'), ('2026-04-06', 'Easter Monday'),
  ('2026-05-04', 'Early May bank holiday'), ('2026-05-25', 'Spring bank holiday'),
  ('2026-08-31', 'Summer bank holiday'), ('2026-12-25', 'Christmas Day'),
  ('2026-12-28', 'Boxing Day (substitute day)'),
  ('2027-01-01', 'New Year''s Day'), ('2027-03-26', 'Good Friday'), ('2027-03-29', 'Easter Monday'),
  ('2027-05-03', 'Early May bank holiday'), ('2027-05-31', 'Spring bank holiday'),
  ('2027-08-30', 'Summer bank holiday'), ('2027-12-27', 'Christmas Day (substitute day)'),
  ('2027-12-28', 'Boxing Day (substitute day)')
) as h (day, name)
on conflict (tenant_id, day) do nothing;
