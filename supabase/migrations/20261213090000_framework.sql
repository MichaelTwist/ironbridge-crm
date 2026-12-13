-- The IronBridge core framework (FORGE): the stages every client job follows, the gate checklist
-- that closes each stage, and the standard tasks each stage adds to an engagement's programme.
-- Admins can rename and reshape it at any time (Settings > Framework); engagements keep their
-- own record of which gate items were ticked, by whom and when.

-- The framework's name (one row per tenant).
create table public.framework_setting (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null default 'FORGE' check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id)
);
comment on table public.framework_setting is 'The name of the tenant''s delivery framework.';
select app.apply_spine_rules('public.framework_setting', 'admin');

-- The stages, in order. starts_with_previous means the stage runs alongside the one before it
-- (FORGE: Find and Order both start on day one).
create table public.framework_stage (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  position integer not null check (position between 1 and 100), -- 100 is kept free for reordering
  name text not null check (char_length(name) between 1 and 40),
  summary text check (char_length(summary) <= 300),
  starts_with_previous boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, position)
);
comment on table public.framework_stage is 'Stages of the delivery framework, in order.';
select app.apply_spine_rules('public.framework_stage', 'admin');

-- What must be true before a stage is finished.
create table public.framework_gate_item (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  stage_id uuid not null,
  body text not null check (char_length(body) between 1 and 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, stage_id) references public.framework_stage (tenant_id, id) on delete cascade
);
create index framework_gate_item_stage_idx on public.framework_gate_item (tenant_id, stage_id, sort_order);
comment on table public.framework_gate_item is 'The gate checklist that closes a framework stage.';
select app.apply_spine_rules('public.framework_gate_item', 'admin');

-- The standard tasks a stage adds to a programme. The last task of each stage is followed by a
-- gate milestone, added automatically.
create table public.framework_task_template (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  stage_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  duration_days integer not null default 1 check (duration_days between 0 and 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, stage_id) references public.framework_stage (tenant_id, id) on delete cascade
);
create index framework_task_template_stage_idx on public.framework_task_template (tenant_id, stage_id, sort_order);
comment on table public.framework_task_template is 'Standard programme tasks for a framework stage.';
select app.apply_spine_rules('public.framework_task_template', 'admin');

-- Programme tasks can belong to a stage. Removing a stage leaves its tasks in place, unstaged.
alter table public.programme_task add column stage_id uuid;
alter table public.programme_task
  add constraint programme_task_stage_fkey foreign key (tenant_id, stage_id)
  references public.framework_stage (tenant_id, id) on delete set null (stage_id);
create index programme_task_stage_idx on public.programme_task (tenant_id, stage_id);

-- A ticked gate item on an engagement. The wording is copied when ticked, so the record still
-- reads correctly if the checklist is later reworded or the item removed. Who ticked it and when
-- are created_by and created_at (and the audit log).
create table public.engagement_gate_check (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  gate_item_id uuid,
  stage_id uuid,
  body text not null check (char_length(body) between 1 and 200),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (engagement_id, gate_item_id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade,
  foreign key (tenant_id, gate_item_id)
    references public.framework_gate_item (tenant_id, id) on delete set null (gate_item_id),
  foreign key (tenant_id, stage_id)
    references public.framework_stage (tenant_id, id) on delete set null (stage_id)
);
create index engagement_gate_check_engagement_idx on public.engagement_gate_check (tenant_id, engagement_id);
comment on table public.engagement_gate_check is 'Gate checklist items ticked on an engagement.';
select app.apply_spine_rules('public.engagement_gate_check', 'standard');

-- The FORGE starting point for a tenant. Safe to run twice: it does nothing if the tenant already
-- has stages.
create function app.seed_framework(tenant uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  s uuid;
  stage record;
  i integer;
begin
  if exists (select 1 from public.framework_stage where tenant_id = tenant) then
    return;
  end if;
  insert into public.framework_setting (tenant_id, name) values (tenant, 'FORGE')
  on conflict (tenant_id) do nothing;

  for stage in
    select * from (values
      (1, 'Find', 'Map how the business really works, document each process as we go, and put a pound value on the waste.', false,
        array['Processes in scope agreed with the client',
              'Each process documented: steps, people, systems and time taken',
              'Waste costed in pounds',
              'Client agrees the descriptions and picks the priorities'],
        array['Kick-off and process walk-through|1', 'Document the processes|3', 'Cost the waste|1', 'Review with the client|1']),
      (2, 'Order', 'Check the systems and data the business relies on against what it must comply with, and put right what needs changing.', true,
        array['Data held, and where it is kept, recorded',
              'UK GDPR basics checked: ICO fee, lawful basis, privacy notice',
              'Cyber Essentials basics checked',
              'Staff use of AI tools checked',
              'Fix list agreed, with no red item that would make a trial unsafe'],
        array['Systems and data inventory|1', 'Compliance check|2', 'Agree the fix list|1']),
      (3, 'Reimagine', 'Find where AI or automation would help most, score each idea, and plan the chosen one.', false,
        array['Ideas scored on value, effort and risk',
              'AI impact check done (PRO-03)',
              'Trial plan and success measure signed off by the client'],
        array['Opportunity workshop|1', 'Score and rank the ideas|1', 'AI impact check|1', 'Write the trial plan|1']),
      (4, 'Gauge', 'Build and run the trial in the client''s own tools, with a human check in place, and measure it against the baseline.', false,
        array['Baseline measured before the trial',
              'Staff trained and a human check in place',
              'Trial tested against its acceptance criteria',
              'Result measured in hours and pounds',
              'Decision recorded: embed, change or stop'],
        array['Build the trial|5', 'Train the staff|1', 'Run and measure the trial|10']),
      (5, 'Embed', 'Tweak and tidy up, write the final procedure, hand over, then choose the next process.', false,
        array['Tweaks made and the final procedure documented',
              'Handover pack given to the client',
              'Monitoring agreed',
              'Client acceptance recorded',
              'Feedback requested',
              'Next process chosen, or the engagement closed'],
        array['Tweaks and tidy-up|3', 'Write the final procedure|1', 'Handover|1'])
    ) as v (position, name, summary, with_previous, gates, tasks)
  loop
    insert into public.framework_stage (tenant_id, position, name, summary, starts_with_previous)
    values (tenant, stage.position, stage.name, stage.summary, stage.with_previous)
    returning id into s;
    for i in 1 .. array_length(stage.gates, 1) loop
      insert into public.framework_gate_item (tenant_id, stage_id, body, sort_order)
      values (tenant, s, stage.gates[i], i);
    end loop;
    for i in 1 .. array_length(stage.tasks, 1) loop
      insert into public.framework_task_template (tenant_id, stage_id, name, duration_days, sort_order)
      values (tenant, s, split_part(stage.tasks[i], '|', 1), split_part(stage.tasks[i], '|', 2)::integer, i);
    end loop;
  end loop;
end
$$;
revoke all on function app.seed_framework(uuid) from public, anon, authenticated;

-- Every new tenant starts with FORGE; existing tenants get it now.
create function app.seed_framework_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.seed_framework(new.id);
  return new;
end
$$;
revoke all on function app.seed_framework_for_new_tenant() from public, anon, authenticated;
create trigger seed_framework after insert on public.tenant
  for each row execute function app.seed_framework_for_new_tenant();

select set_config('app.source', 'system', true);
select app.seed_framework(id) from public.tenant;
