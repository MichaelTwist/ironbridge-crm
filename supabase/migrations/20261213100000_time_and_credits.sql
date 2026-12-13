-- FORGE phase 2: time logging, stage weights and the client credit balance.
--
-- How credits work (decided 13 Dec 2026, see the CRM decisions log):
--   * A client (organisation) buys credits. Purchases and corrections are an append-only ledger.
--   * An engagement is either 'fixed' (every Gantt task has an agreed credit allocation, drawn in
--     full once the task starts; a stage's weight is the total of its tasks; overruns are
--     IronBridge's) or 'time' (billable time logged draws credits down by the hour). Usage is worked out live by lib/credits.ts, so it always
--     matches the time and stage records it comes from.
--   * Credits expire a set number of months after purchase; usage is taken from the oldest first.
-- The currency's name, value and rate are settings, so "Ingots" can be renamed at any time.

alter table public.framework_setting
  add column credit_name text not null default 'Ingots' check (char_length(credit_name) between 1 and 30),
  add column credit_value_gbp numeric(8, 2) not null default 100 check (credit_value_gbp > 0),
  add column credits_per_hour numeric(5, 2) not null default 1 check (credits_per_hour > 0),
  add column credit_expiry_months integer not null default 12 check (credit_expiry_months between 1 and 60),
  add column low_balance_percent integer not null default 25 check (low_balance_percent between 0 and 100);

alter table public.engagement
  add column billing_mode text not null default 'fixed' check (billing_mode in ('fixed', 'time'));
comment on column public.engagement.billing_mode is
  'fixed: task credit allocations draw down credits; time: billable time draws down by the hour.';

-- Every checklist item becomes a sub-task under its stage on the Gantt, and every task carries an
-- editable credit allocation. A stage's weight is the total of its tasks' credits.
alter table public.framework_task_template
  add column credits numeric(8, 1) not null default 1 check (credits between 0 and 100000);
alter table public.framework_gate_item
  add column duration_days integer not null default 0 check (duration_days between 0 and 1000),
  add column credits numeric(8, 1) not null default 0.5 check (credits between 0 and 100000);
alter table public.programme_task
  add column credits numeric(8, 1) not null default 0 check (credits between 0 and 100000),
  add column gate_item_id uuid;
alter table public.programme_task
  add constraint programme_task_gate_item_fkey foreign key (tenant_id, gate_item_id)
  references public.framework_gate_item (tenant_id, id) on delete set null (gate_item_id);
create index programme_task_gate_item_idx on public.programme_task (tenant_id, engagement_id, gate_item_id);
comment on column public.programme_task.credits is 'Credits allocated to this task (fixed engagements draw them once it starts).';
comment on column public.programme_task.gate_item_id is 'The gate checklist item this sub-task delivers; ticking one completes the other.';

-- Starting allocations for FORGE's standard tasks: roughly one credit (an hour) per working day,
-- and half a credit per checklist check. Admins change them in Settings.
update public.framework_task_template set credits = greatest(duration_days, 1);

-- Keep a checklist sub-task and its tick in step, whichever is changed.
create function app.sync_gate_from_task()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.gate_item_id is null then
    return null;
  end if;
  if new.percent_complete >= 100 and (tg_op = 'INSERT' or old.percent_complete < 100) then
    insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body)
    select new.tenant_id, new.engagement_id, g.id, g.stage_id, g.body
    from public.framework_gate_item g where g.id = new.gate_item_id
    on conflict (engagement_id, gate_item_id) do nothing;
  elsif tg_op = 'UPDATE' and new.percent_complete < 100 and old.percent_complete >= 100 then
    delete from public.engagement_gate_check
    where engagement_id = new.engagement_id and gate_item_id = new.gate_item_id;
  end if;
  return null;
end
$$;
revoke all on function app.sync_gate_from_task() from public, anon, authenticated;
create trigger sync_gate_from_task after insert or update of percent_complete on public.programme_task
  for each row execute function app.sync_gate_from_task();

create function app.sync_task_from_gate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.gate_item_id is not null then
    update public.programme_task set percent_complete = 100
    where engagement_id = new.engagement_id and gate_item_id = new.gate_item_id
      and percent_complete < 100;
  elsif tg_op = 'DELETE' and old.gate_item_id is not null then
    update public.programme_task set percent_complete = 0
    where engagement_id = old.engagement_id and gate_item_id = old.gate_item_id
      and percent_complete >= 100;
  end if;
  return null;
end
$$;
revoke all on function app.sync_task_from_gate() from public, anon, authenticated;
create trigger sync_task_from_gate after insert or delete on public.engagement_gate_check
  for each row execute function app.sync_task_from_gate();

-- Time spent on an engagement, optionally against a programme task (and so a stage).
create table public.time_entry (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  task_id uuid,
  user_id uuid not null,
  work_date date not null,
  minutes integer not null check (minutes between 1 and 1440),
  note text check (char_length(note) <= 500),
  billable boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id, task_id)
    references public.programme_task (tenant_id, engagement_id, id) on delete set null (task_id),
  foreign key (tenant_id, user_id) references public.app_user (tenant_id, id)
);
create index time_entry_engagement_idx on public.time_entry (tenant_id, engagement_id, work_date);
create index time_entry_user_idx on public.time_entry (tenant_id, user_id, work_date);
comment on table public.time_entry is 'Time logged on an engagement.';
select app.apply_spine_rules('public.time_entry', 'standard');

-- Credits bought by a client, and corrections. Append-only: a mistake is fixed with a correcting
-- adjustment, so the history always adds up. Admins only.
create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  engagement_id uuid,
  kind text not null check (kind in ('purchase', 'adjustment')),
  credits numeric(9, 1) not null check (credits <> 0 and credits between -100000 and 100000),
  amount_gbp numeric(12, 2) check (amount_gbp >= 0),
  occurred_on date not null,
  expires_on date,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  check (kind <> 'purchase' or credits > 0),
  check (expires_on is null or expires_on >= occurred_on),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id)
);
create index credit_ledger_org_idx on public.credit_ledger (tenant_id, organisation_id, occurred_on);
comment on table public.credit_ledger is 'Client credit purchases and corrections (append-only).';
select app.apply_spine_rules('public.credit_ledger', 'append_only');
create policy credit_ledger_insert_admin on public.credit_ledger for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.is_admin()));
