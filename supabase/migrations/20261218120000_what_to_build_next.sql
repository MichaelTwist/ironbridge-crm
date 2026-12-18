-- "What to build next" (CRM-REQ-003 REQ-127 to REQ-147, built and tested first in the trial repo as run 3).
--
-- The recommendations themselves are worked out in lib/recommendations.ts from the maps (the same
-- every time, REQ-129). The database keeps: each step's work type, the build type catalogue (admins),
-- dismissals, links from opportunities and trials, Rivet's summary drafts and the published snapshots
-- the client portal reads. Every table: tenant isolation, row-level security, audit trigger and the
-- Delivery module rules (REQ-144). Snapshots and Rivet drafts are permanent.

-- ---------------------------------------------------------------- work type on each step (REQ-127)

alter table public.map_step
  add column work_type text check (work_type in
    ('data_entry', 'approval', 'reading', 'writing', 'searching', 'reporting', 'checking', 'other'));
comment on column public.map_step.work_type is 'What kind of work the step is; the build catalogue matches on it (REQ-127).';

create or replace function public.save_map_steps(p_map uuid, p_lanes jsonb, p_steps jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  mp public.process_map;
  lane_ids uuid[] := '{}';
  step_ids uuid[] := '{}';
  x jsonb;
  b jsonb;
  i int;
  lid uuid;
  sid uuid;
begin
  select * into mp from public.process_map where id = p_map for update;
  if mp.id is null then raise exception 'Map not found' using errcode = 'P0002'; end if;
  if not (select app.can_write('delivery')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_lanes, '[]')) = 0 then raise exception 'A map needs at least one lane' using errcode = 'P0001'; end if;

  -- Lanes
  for i in 0 .. jsonb_array_length(p_lanes) - 1 loop
    x := p_lanes -> i;
    lid := nullif(x ->> 'id', '')::uuid;
    if lid is not null and exists (select 1 from public.map_lane where id = lid and map_id = p_map) then
      update public.map_lane set name = x ->> 'name', kind = coalesce(x ->> 'kind', 'role'),
        hourly_cost = coalesce((x ->> 'hourly_cost')::numeric, 0), sort = i where id = lid;
    else
      insert into public.map_lane (tenant_id, map_id, name, kind, hourly_cost, sort)
      values (mp.tenant_id, p_map, x ->> 'name', coalesce(x ->> 'kind', 'role'), coalesce((x ->> 'hourly_cost')::numeric, 0), i)
      returning id into lid;
    end if;
    lane_ids := lane_ids || lid;
  end loop;

  -- Steps (lane given by its place in p_lanes)
  delete from public.map_branch where map_id = p_map;
  for i in 0 .. jsonb_array_length(coalesce(p_steps, '[]')) - 1 loop
    x := p_steps -> i;
    lid := lane_ids[(x ->> 'lane')::int + 1];
    if lid is null then raise exception 'Step % has no lane', i + 1 using errcode = 'P0001'; end if;
    sid := nullif(x ->> 'id', '')::uuid;
    if sid is not null and exists (select 1 from public.map_step where id = sid and map_id = p_map) then
      update public.map_step set
        lane_id = lid, sort = i, kind = x ->> 'kind', name = x ->> 'name',
        touch_minutes = coalesce((x ->> 'touch_minutes')::int, 0), wait_minutes = coalesce((x ->> 'wait_minutes')::int, 0),
        per_month = coalesce((x ->> 'per_month')::int, 0), value = coalesce(x ->> 'value', 'needed'),
        waste_share = (x ->> 'waste_share')::int,
        wastes = coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'wastes') w), '{}'),
        systems = coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'systems') w), '{}'),
        personal_data = coalesce((x ->> 'personal_data')::boolean, false), pain = nullif(x ->> 'pain', ''),
        hourly_cost = (x ->> 'hourly_cost')::numeric,
        auto_repetitive = (x ->> 'auto_repetitive')::int, auto_rules = (x ->> 'auto_rules')::int,
        auto_digital = (x ->> 'auto_digital')::int, auto_volume = (x ->> 'auto_volume')::int,
        measured = coalesce((x ->> 'measured')::boolean, false),
        work_type = nullif(x ->> 'work_type', '')
       where id = sid;
    else
      insert into public.map_step (tenant_id, map_id, lane_id, sort, kind, name, touch_minutes, wait_minutes, per_month,
        value, waste_share, wastes, systems, personal_data, pain, hourly_cost, auto_repetitive, auto_rules, auto_digital,
        auto_volume, measured, source_quote, copied_from_step, work_type)
      values (mp.tenant_id, p_map, lid, i, x ->> 'kind', x ->> 'name', coalesce((x ->> 'touch_minutes')::int, 0),
        coalesce((x ->> 'wait_minutes')::int, 0), coalesce((x ->> 'per_month')::int, 0), coalesce(x ->> 'value', 'needed'),
        (x ->> 'waste_share')::int,
        coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'wastes') w), '{}'),
        coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'systems') w), '{}'),
        coalesce((x ->> 'personal_data')::boolean, false), nullif(x ->> 'pain', ''), (x ->> 'hourly_cost')::numeric,
        (x ->> 'auto_repetitive')::int, (x ->> 'auto_rules')::int, (x ->> 'auto_digital')::int, (x ->> 'auto_volume')::int,
        coalesce((x ->> 'measured')::boolean, false), nullif(x ->> 'source_quote', ''),
        (select s.id from public.map_step s where s.id = nullif(x ->> 'copied_from_step', '')::uuid and s.tenant_id = mp.tenant_id),
        nullif(x ->> 'work_type', ''))
      returning id into sid;
    end if;
    step_ids := step_ids || sid;
  end loop;
  delete from public.map_step where map_id = p_map and not (id = any (step_ids));
  delete from public.map_lane where map_id = p_map and not (id = any (lane_ids));

  -- Branches
  for i in 0 .. jsonb_array_length(coalesce(p_steps, '[]')) - 1 loop
    for b in select * from jsonb_array_elements(coalesce(p_steps -> i -> 'branches', '[]')) loop
      if step_ids[(b ->> 'to')::int + 1] is null then
        raise exception 'A branch of step % goes to a step that doesn''t exist', i + 1 using errcode = 'P0001';
      end if;
      insert into public.map_branch (tenant_id, map_id, step_id, to_step_id, label, share, sort)
      values (mp.tenant_id, p_map, step_ids[i + 1], step_ids[(b ->> 'to')::int + 1], b ->> 'label', (b ->> 'share')::int,
              coalesce((b ->> 'sort')::int, 0));
    end loop;
  end loop;

  perform app.refresh_process_from_maps(mp.process_id);
end
$$;

create or replace function public.copy_process_map(p_map uuid, p_title text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  mp public.process_map;
  nid uuid;
begin
  select * into mp from public.process_map where id = p_map;
  if mp.id is null then raise exception 'Map not found' using errcode = 'P0002'; end if;
  insert into public.process_map (tenant_id, process_id, kind, title, status, copied_from)
  values (mp.tenant_id, mp.process_id, 'to_be', coalesce(nullif(btrim(p_title), ''), regexp_replace(mp.title, ':\s*as is$', '', 'i') || ': to be'), 'draft', mp.id)
  returning id into nid;
  create temp table if not exists pg_temp.lane_map (old uuid, new uuid) on commit drop;
  create temp table if not exists pg_temp.step_map (old uuid, new uuid) on commit drop;
  delete from pg_temp.lane_map; delete from pg_temp.step_map;
  with src as (select * from public.map_lane where map_id = mp.id),
       ins as (insert into public.map_lane (tenant_id, map_id, name, kind, hourly_cost, sort)
               select tenant_id, nid, name, kind, hourly_cost, sort from src returning id, sort)
  insert into pg_temp.lane_map select s.id, i.id from src s join ins i using (sort);
  with src as (select * from public.map_step where map_id = mp.id),
       ins as (insert into public.map_step (tenant_id, map_id, lane_id, sort, kind, name, touch_minutes, wait_minutes, per_month,
                 value, waste_share, wastes, systems, personal_data, pain, hourly_cost, auto_repetitive, auto_rules, auto_digital,
                 auto_volume, measured, source_quote, copied_from_step, work_type)
               select s.tenant_id, nid, l.new, s.sort, s.kind, s.name, s.touch_minutes, s.wait_minutes, s.per_month, s.value,
                 s.waste_share, s.wastes, s.systems, s.personal_data, s.pain, s.hourly_cost, s.auto_repetitive, s.auto_rules,
                 s.auto_digital, s.auto_volume, s.measured, s.source_quote, s.id, s.work_type
                 from src s join pg_temp.lane_map l on l.old = s.lane_id
               returning id, copied_from_step)
  insert into pg_temp.step_map select copied_from_step, id from ins;
  insert into public.map_branch (tenant_id, map_id, step_id, to_step_id, label, share, sort)
  select b.tenant_id, nid, f.new, t.new, b.label, b.share, b.sort
    from public.map_branch b join pg_temp.step_map f on f.old = b.step_id join pg_temp.step_map t on t.old = b.to_step_id
   where b.map_id = mp.id;
  return nid;
end
$$;

-- ---------------------------------------------------------------- settings and catalogue (REQ-128, REQ-131)

alter table public.framework_setting
  add column rec_quick_win_months int not null default 3 check (rec_quick_win_months between 1 and 60),
  add column rec_bigger_build_months int not null default 12 check (rec_bigger_build_months between 1 and 120),
  add constraint rec_month_limits check (rec_quick_win_months <= rec_bigger_build_months);

create table public.build_type (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  key text not null check (key ~ '^[a-z][a-z_]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  client_wording text not null check (char_length(btrim(client_wording)) between 1 and 400),
  work_types text[] not null default '{}' check (work_types <@ array['data_entry', 'approval', 'reading', 'writing', 'searching', 'reporting', 'checking', 'other']),
  -- null only for Fix first, whose saving is the waste (T42)
  saving_share int check (saving_share between 1 and 100),
  base_ingots numeric(5, 1) not null check (base_ingots between 0 and 500 and base_ingots * 2 = trunc(base_ingots * 2)),
  per_step_ingots numeric(5, 1) not null default 0 check (per_step_ingots between 0 and 100 and per_step_ingots * 2 = trunc(per_step_ingots * 2)),
  per_system_ingots numeric(5, 1) not null default 0 check (per_system_ingots between 0 and 100 and per_system_ingots * 2 = trunc(per_system_ingots * 2)),
  min_score int not null default 10 check (min_score between 0 and 20),
  min_systems int not null default 0 check (min_systems between 0 and 10),
  ai boolean not null default false,
  active boolean not null default true,
  sort int not null,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, key),
  check ((key = 'fix_first') = (saving_share is null))
);
comment on table public.build_type is 'The catalogue of builds HQ can recommend; admins edit it in Settings (REQ-128).';
select app.apply_spine_rules('public.build_type', 'admin');

-- Fix first can't be switched off or renamed away: the process-first rule depends on it (REQ-132).
create function app.guard_fix_first()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and old.key = 'fix_first' then
    raise exception 'Fix first is part of the rules and can''t be removed' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.key = 'fix_first' and (new.key <> 'fix_first' or not new.active) then
    raise exception 'Fix first is part of the rules and stays on' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end
$$;
create trigger guard_fix_first before update or delete on public.build_type
  for each row execute function app.guard_fix_first();

create function app.seed_build_types(p_tenant uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.build_type (tenant_id, key, name, client_wording, work_types, saving_share, base_ingots,
    per_step_ingots, per_system_ingots, min_score, min_systems, ai, sort)
  select p_tenant, x.key, x.name, x.wording, x.work_types, x.share, x.base, x.per_step, x.per_system, x.min_score, x.min_systems, x.ai, x.sort
    from (values
      ('integration', 'Integration between systems', 'Connect your systems so the same details are typed in once and flow through on their own.', array['data_entry'], 90, 10.0, 1.0, 4.0, 10, 2, false, 10),
      ('approval_workflow', 'Approval workflow with reminders', 'Send approvals to the right person automatically, with reminders, so nothing waits in an inbox.', array['approval'], 50, 6.0, 1.0, 0.0, 10, 0, false, 20),
      ('document_reading', 'AI document reading', 'Let AI read the documents that arrive and pull out the details, with a person checking.', array['reading'], 70, 8.0, 1.0, 2.0, 10, 0, true, 30),
      ('ai_drafting', 'AI drafting with a person approving', 'Let AI draft the routine writing for a person to check and send.', array['writing'], 50, 5.0, 1.0, 0.0, 10, 0, true, 40),
      ('knowledge_assistant', 'Knowledge assistant', 'Give your team an assistant that finds answers in your own documents and records.', array['searching'], 40, 8.0, 0.5, 2.0, 10, 0, true, 50),
      ('dashboard', 'Live dashboard', 'Replace reports built by hand with a dashboard that keeps itself up to date.', array['reporting'], 80, 6.0, 0.5, 2.0, 10, 0, false, 60),
      ('entry_checks', 'Checks at the point of entry', 'Check details as they are entered, so mistakes are caught before they cause rework.', array['checking', 'data_entry'], 60, 5.0, 1.0, 0.0, 10, 0, false, 70),
      ('fix_first', 'Fix first', 'Change the way this is done before building anything: these steps are waste.', array[]::text[], null, 2.0, 0.5, 0.0, 0, 0, false, 0)
    ) as x(key, name, wording, work_types, share, base, per_step, per_system, min_score, min_systems, ai, sort)
  on conflict (tenant_id, key) do nothing
$$;
revoke all on function app.seed_build_types(uuid) from public, anon, authenticated;

create function app.framework_setting_seed_build_types()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_build_types(new.tenant_id);
  return new;
end
$$;
create trigger seed_build_types after insert on public.framework_setting
  for each row execute function app.framework_setting_seed_build_types();
select app.seed_build_types(tenant_id) from public.framework_setting;

-- ---------------------------------------------------------------- dismissals (REQ-135)

create table public.rec_dismissal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  process_id uuid not null,
  build_type text not null check (build_type ~ '^[a-z][a-z_]{1,39}$'),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  -- The steps behind the recommendation when it was dismissed; if they change it comes back.
  signature text not null check (char_length(signature) between 1 and 200),
  -- The map steps behind it: changing any of them clears the dismissal for good (REQ-135).
  step_ids uuid[] not null default '{}' check (cardinality(step_ids) <= 200),
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, process_id, build_type),
  foreign key (tenant_id, process_id) references public.client_process (tenant_id, id) on delete cascade
);
select app.apply_spine_rules('public.rec_dismissal', 'standard');
select app.apply_module_rules('public.rec_dismissal', 'delivery', true);
create index rec_dismissal_steps_idx on public.rec_dismissal using gin (step_ids);

-- A dismissal lasts until the steps behind it change (REQ-135): a change to anything the rules read
-- removes it, as the person making the change (so it is audited and needs Delivery edit).
create function app.clear_dismissals_on_step_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.touch_minutes, old.per_month, old.value, old.waste_share, old.work_type, old.auto_repetitive, old.auto_rules,
      old.auto_digital, old.auto_volume, old.personal_data, old.measured, old.systems, old.hourly_cost, old.lane_id, old.kind)
     is distinct from
     (new.touch_minutes, new.per_month, new.value, new.waste_share, new.work_type, new.auto_repetitive, new.auto_rules,
      new.auto_digital, new.auto_volume, new.personal_data, new.measured, new.systems, new.hourly_cost, new.lane_id, new.kind) then
    delete from public.rec_dismissal where step_ids @> array[new.id];
  end if;
  return new;
end
$$;
create trigger clear_dismissals after update on public.map_step
  for each row execute function app.clear_dismissals_on_step_change();

-- ---------------------------------------------------------------- opportunities and trials (REQ-136, REQ-143)

alter table public.ai_opportunity
  add column rec_build_type text check (rec_build_type ~ '^[a-z][a-z_]{1,39}$');
comment on column public.ai_opportunity.rec_build_type is
  'Set when the opportunity came from a "What to build next" recommendation: its build type (with process_id).';
create unique index ai_opportunity_one_per_rec on public.ai_opportunity (tenant_id, process_id, rec_build_type)
  where rec_build_type is not null;

-- "Add to AI opportunities" from a recommendation: one per process and build type, however often pressed.
-- Runs as the person, so the Delivery rules and the audit trail apply. Trials link to it through
-- trial_result.opportunity_id, which is how predicted is compared with actual (REQ-143).
create function public.add_recommendation_opportunity(
  p_process uuid, p_build_type text, p_idea text, p_value numeric, p_effort int, p_risk int)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  rp public.client_process;
  nid uuid;
begin
  select * into rp from public.client_process where id = p_process;
  if rp.id is null then raise exception 'Process not found' using errcode = 'P0002'; end if;
  select id into nid from public.ai_opportunity where process_id = rp.id and rec_build_type = p_build_type;
  if nid is not null then return nid; end if;
  insert into public.ai_opportunity (tenant_id, organisation_id, engagement_id, process_id, title, value_gbp_year, effort, risk, rec_build_type)
  values (rp.tenant_id, rp.organisation_id, rp.engagement_id, rp.id, left(btrim(p_idea), 200), p_value, p_effort, p_risk, p_build_type)
  on conflict (tenant_id, process_id, rec_build_type) where rec_build_type is not null do nothing
  returning id into nid;
  if nid is null then
    select id into nid from public.ai_opportunity where process_id = rp.id and rec_build_type = p_build_type;
  end if;
  return nid;
end
$$;
revoke all on function public.add_recommendation_opportunity(uuid, text, text, numeric, int, int) from public, anon;
grant execute on function public.add_recommendation_opportunity(uuid, text, text, numeric, int, int) to authenticated;

-- ---------------------------------------------------------------- "Draft the to be map" (REQ-137, T49)

-- Copies the "as is" map and cuts the matched steps' touch time by the saving share, rounded to whole
-- minutes half away from zero. Nothing else changes.
create function public.draft_to_be_from_recommendation(p_map uuid, p_steps uuid[], p_share int, p_title text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  mp public.process_map;
  nid uuid;
begin
  select * into mp from public.process_map where id = p_map;
  if mp.id is null then raise exception 'Map not found' using errcode = 'P0002'; end if;
  if mp.kind <> 'as_is' then raise exception 'Only an "as is" map can be drafted from' using errcode = 'P0001'; end if;
  if p_share is null or p_share not between 1 and 100 then raise exception 'Saving share must be 1 to 100' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(p_steps) s where not exists (select 1 from public.map_step m where m.id = s and m.map_id = mp.id)) then
    raise exception 'A step is not on this map' using errcode = 'P0001';
  end if;
  nid := public.copy_process_map(mp.id, p_title);
  update public.map_step set touch_minutes = round(touch_minutes * (100 - p_share) / 100.0)::int
   where map_id = nid and copied_from_step = any (p_steps);
  return nid;
end
$$;
revoke all on function public.draft_to_be_from_recommendation(uuid, uuid[], int, text) from public, anon;
grant execute on function public.draft_to_be_from_recommendation(uuid, uuid[], int, text) to authenticated;

-- ---------------------------------------------------------------- Rivet's summary drafts (REQ-141, REQ-142)

create table public.rec_summary_draft (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  model text not null check (char_length(model) between 1 and 80),
  -- Exactly what Rivet was sent and what it wrote, unedited, for the audit trail.
  sent jsonb not null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade
);
select app.apply_spine_rules('public.rec_summary_draft', 'append_only');
select app.apply_module_rules('public.rec_summary_draft', 'delivery', true);
create policy rec_summary_draft_insert_delivery on public.rec_summary_draft for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.can_write('delivery')));

-- ---------------------------------------------------------------- published snapshots (REQ-138, REQ-139)

create table public.rec_snapshot (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  content jsonb not null check (jsonb_typeof(content) = 'object' and jsonb_typeof(content -> 'recommendations') = 'array'),
  -- The inputs the list was worked out from; when today's differ, staff see "Out of date" (REQ-139).
  signature text not null check (char_length(signature) between 1 and 200),
  summary text check (char_length(btrim(summary)) between 1 and 4000),
  summary_draft_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  -- A Rivet summary is only published once a person has confirmed it (REQ-141).
  check (summary_draft_id is null or summary is not null),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, summary_draft_id) references public.rec_summary_draft (tenant_id, id)
);
create index rec_snapshot_org_idx on public.rec_snapshot (tenant_id, organisation_id, created_at desc);
select app.apply_spine_rules('public.rec_snapshot', 'append_only');
select app.apply_module_rules('public.rec_snapshot', 'delivery', true);
create policy rec_snapshot_insert_delivery on public.rec_snapshot for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.can_write('delivery')));

-- The latest published list for the signed-in client, read-only (REQ-138).
create function public.portal_recommendations()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  p record;
begin
  select * into p from app.portal_grant();
  if p.id is null then return null; end if;
  return (select jsonb_build_object('published_at', s.created_at, 'content', s.content, 'summary', s.summary,
                                    'summary_by_rivet', s.summary_draft_id is not null)
            from public.rec_snapshot s
           where s.organisation_id = p.organisation_id and s.tenant_id = p.tenant_id
           order by s.created_at desc, s.id desc limit 1);
end
$$;
revoke all on function public.portal_recommendations() from public, anon;
grant execute on function public.portal_recommendations() to authenticated;
