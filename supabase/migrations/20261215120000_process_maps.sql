-- Living process maps (Delivery): built and tested first in the build-from-spec trial (run 2,
-- REQ-105 to REQ-126, report CRM-REP-002), then brought here. The step list is the truth; the
-- drawings are made from it.
--
-- Every new table: tenant isolation, row-level security, the audit trigger and Delivery module
-- rules. Client comments and sign-offs are permanent. Drafting a map from a meeting transcript
-- (Rivet) comes once meeting transcripts are in HQ (pull request 28).

alter table public.framework_setting
  add column map_shortlist_threshold smallint not null default 14
    check (map_shortlist_threshold between 4 and 20);
comment on column public.framework_setting.map_shortlist_threshold is
  'A map step whose automation score (4 ratings of 1 to 5) is at least this is on the automation shortlist.';

-- What the published maps say about a process, kept on the register row so every screen (and the
-- client portal) reads the same figures. Written only by app.refresh_process_from_maps().
alter table public.client_process
  add column map_waste_gbp_year numeric(12, 2) check (map_waste_gbp_year >= 0),
  add column map_saving_gbp_year numeric(12, 2),
  add column map_saving_hours_month numeric(10, 2);

-- ---------------------------------------------------------------- maps, lanes, steps, branches

create table public.process_map (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  process_id uuid not null,
  kind text not null check (kind in ('as_is', 'to_be')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  status text not null default 'draft' check (status in ('draft', 'checked', 'published')),
  copied_from uuid,
  published_on date,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  check (status <> 'published' or published_on is not null),
  foreign key (tenant_id, process_id) references public.client_process (tenant_id, id) on delete cascade,
  foreign key (tenant_id, copied_from) references public.process_map (tenant_id, id) on delete set null (copied_from)
);
-- One "as is" map per process (REQ-105).
create unique index process_map_one_as_is on public.process_map (tenant_id, process_id) where kind = 'as_is';
select app.apply_spine_rules('public.process_map', 'standard');
select app.apply_module_rules('public.process_map', 'delivery', true);

create table public.map_lane (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  map_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'role' check (kind in ('role', 'system')),
  hourly_cost numeric(8, 2) not null default 0 check (hourly_cost between 0 and 10000),
  sort int not null,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, map_id, id),
  foreign key (tenant_id, map_id) references public.process_map (tenant_id, id) on delete cascade
);
select app.apply_spine_rules('public.map_lane', 'standard');
select app.apply_module_rules('public.map_lane', 'delivery', true);

create table public.map_step (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  map_id uuid not null,
  lane_id uuid not null,
  sort int not null,
  kind text not null check (kind in ('start', 'end', 'task', 'decision', 'wait')),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  touch_minutes int not null default 0 check (touch_minutes between 0 and 100000),
  wait_minutes int not null default 0 check (wait_minutes between 0 and 1000000),
  per_month int not null default 0 check (per_month between 0 and 1000000),
  value text not null default 'needed' check (value in ('adds', 'needed', 'waste')),
  waste_share int check (waste_share between 0 and 100),
  wastes text[] not null default '{}' check (wastes <@ array['defects', 'overproduction', 'waiting', 'unused_talent', 'transport', 'inventory', 'motion', 'extra_processing']),
  systems text[] not null default '{}' check (cardinality(systems) <= 20),
  personal_data boolean not null default false,
  pain text check (char_length(pain) <= 500),
  hourly_cost numeric(8, 2) check (hourly_cost between 0 and 10000),
  auto_repetitive int check (auto_repetitive between 1 and 5),
  auto_rules int check (auto_rules between 1 and 5),
  auto_digital int check (auto_digital between 1 and 5),
  auto_volume int check (auto_volume between 1 and 5),
  measured boolean not null default false,
  source_quote text check (char_length(source_quote) <= 1000),
  copied_from_step uuid,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, map_id, id),
  unique (tenant_id, map_id, sort) deferrable initially deferred,
  -- A waste share only makes sense on a "needed" step (T26).
  check (waste_share is null or value = 'needed'),
  -- All four automation ratings or none (T30).
  check (num_nulls(auto_repetitive, auto_rules, auto_digital, auto_volume) in (0, 4)),
  check (kind not in ('start', 'end') or (touch_minutes = 0 and wait_minutes = 0)),
  foreign key (tenant_id, map_id) references public.process_map (tenant_id, id) on delete cascade,
  foreign key (tenant_id, map_id, lane_id) references public.map_lane (tenant_id, map_id, id) on delete cascade,
  foreign key (tenant_id, copied_from_step) references public.map_step (tenant_id, id) on delete set null (copied_from_step)
);
select app.apply_spine_rules('public.map_step', 'standard');
select app.apply_module_rules('public.map_step', 'delivery', true);

create table public.map_branch (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  map_id uuid not null,
  step_id uuid not null,
  to_step_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 120),
  share int not null check (share between 1 and 100),
  sort int not null default 0,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (tenant_id, id),
  check (step_id <> to_step_id),
  foreign key (tenant_id, map_id, step_id) references public.map_step (tenant_id, map_id, id) on delete cascade,
  foreign key (tenant_id, map_id, to_step_id) references public.map_step (tenant_id, map_id, id) on delete cascade
);
select app.apply_spine_rules('public.map_branch', 'standard');
select app.apply_module_rules('public.map_branch', 'delivery', true);

-- Decisions have two or more branches with shares adding up to 100; only decisions branch (REQ-108).
-- Checked when the transaction commits, so a decision and its branches are saved together.
create function app.check_map_decisions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m uuid := coalesce(new.map_id, old.map_id);
  bad text;
begin
  if not exists (select 1 from public.process_map where id = m) then return null; end if;
  select s.name into bad from public.map_step s
   where s.map_id = m and s.kind = 'decision'
     and ((select count(*) from public.map_branch b where b.step_id = s.id) < 2
       or (select coalesce(sum(b.share), 0) from public.map_branch b where b.step_id = s.id) <> 100)
   limit 1;
  if bad is not null then
    raise exception 'Decision "%" needs two or more branches whose shares add up to 100%%', bad using errcode = 'P0001';
  end if;
  select s.name into bad from public.map_step s
   where s.map_id = m and s.kind <> 'decision' and exists (select 1 from public.map_branch b where b.step_id = s.id) limit 1;
  if bad is not null then
    raise exception 'Only decisions have branches ("%")', bad using errcode = 'P0001';
  end if;
  return null;
end
$$;
create constraint trigger check_decisions after insert or update or delete on public.map_step
  deferrable initially deferred for each row execute function app.check_map_decisions();
create constraint trigger check_decisions after insert or update or delete on public.map_branch
  deferrable initially deferred for each row execute function app.check_map_decisions();


-- ---------------------------------------------------------------- the sums

create function public.map_figures(p_map uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  mp public.process_map;
  -- step cost a year in pence × 60 (exact integers): touch × per month × 12 × rate in pence
  r record;
  hours_num numeric := 0;   -- minutes a month, exact
  cost_num numeric := 0;    -- pence a year × 60
  waste_num numeric := 0;   -- pence a year × 60 × 100
  rework_min numeric := 0;
  rework_num numeric := 0;
  steps jsonb := '[]'::jsonb;
  threshold int;
  cur public.map_step;
  nxt uuid;
  seen uuid[] := '{}';
  lead int := 0;
  adds int := 0;
  touch_total int := 0;
  wait_total int := 0;
  handoffs int := 0;
  prev_lane uuid;
  guard int := 0;
begin
  select * into mp from public.process_map where id = p_map;
  if mp.id is null then return null; end if;
  select coalesce((select s.map_shortlist_threshold from public.framework_setting s where s.tenant_id = mp.tenant_id), 14) into threshold;

  for r in
    select s.*, round(coalesce(s.hourly_cost, l.hourly_cost) * 100) as rate
      from public.map_step s join public.map_lane l on l.id = s.lane_id
     where s.map_id = p_map order by s.sort
  loop
    hours_num := hours_num + r.touch_minutes * r.per_month;
    cost_num := cost_num + r.touch_minutes * r.per_month * 12 * r.rate;
    if r.value = 'waste' then
      waste_num := waste_num + r.touch_minutes * r.per_month * 12 * r.rate * 100;
    elsif r.value = 'needed' then
      waste_num := waste_num + r.touch_minutes * r.per_month * 12 * r.rate * coalesce(r.waste_share, 0);
    end if;
    steps := steps || jsonb_build_object(
      'id', r.id, 'name', r.name, 'kind', r.kind, 'lane_id', r.lane_id,
      'hours_per_month', round(r.touch_minutes * r.per_month / 60.0, 2),
      'cost_per_year_pence', round(r.touch_minutes * r.per_month * 12 * r.rate / 60.0),
      'automation_score', case when r.auto_repetitive is null then null
        else r.auto_repetitive + r.auto_rules + r.auto_digital + r.auto_volume end,
      'shortlisted', r.auto_repetitive is not null
        and r.auto_repetitive + r.auto_rules + r.auto_digital + r.auto_volume >= threshold,
      'measured', r.measured);
  end loop;

  -- Rework (T25): a branch looping back adds share × the steps from its target up to the decision.
  for r in
    select b.share, t.sort as from_sort, d.sort as to_sort
      from public.map_branch b
      join public.map_step d on d.id = b.step_id
      join public.map_step t on t.id = b.to_step_id
     where b.map_id = p_map and t.sort < d.sort
  loop
    select rework_min + r.share * coalesce(sum(s.touch_minutes * s.per_month), 0),
           rework_num + r.share * coalesce(sum(s.touch_minutes * s.per_month * 12 * round(coalesce(s.hourly_cost, l.hourly_cost) * 100)), 0)
      into rework_min, rework_num
      from public.map_step s join public.map_lane l on l.id = s.lane_id
     where s.map_id = p_map and s.sort between r.from_sort and r.to_sort;
  end loop;

  -- Main path (T27): next step in order, or a decision's largest branch (first listed on a tie).
  select * into cur from public.map_step where map_id = p_map order by sort limit 1;
  while cur.id is not null and guard < 10000 loop
    guard := guard + 1;
    if cur.id = any (seen) then exit; end if;
    seen := seen || cur.id;
    lead := lead + cur.touch_minutes + cur.wait_minutes;
    touch_total := touch_total + cur.touch_minutes;
    wait_total := wait_total + cur.wait_minutes;
    if cur.value = 'adds' then adds := adds + cur.touch_minutes; end if;
    if prev_lane is not null and prev_lane <> cur.lane_id then handoffs := handoffs + 1; end if;
    prev_lane := cur.lane_id;
    exit when cur.kind = 'end';
    if cur.kind = 'decision' then
      select b.to_step_id into nxt from public.map_branch b where b.step_id = cur.id order by b.share desc, b.sort, b.id limit 1;
    else
      select s.id into nxt from public.map_step s where s.map_id = p_map and s.sort > cur.sort order by s.sort limit 1;
    end if;
    if nxt is null then exit; end if;
    select * into cur from public.map_step where id = nxt;
    nxt := null;
  end loop;

  return jsonb_build_object(
    'map_id', mp.id,
    'hours_per_month', round((hours_num + rework_min / 100.0) / 60.0, 2),
    'minutes_per_month_exact', hours_num + rework_min / 100.0,
    'cost_per_year_pence', round((cost_num + rework_num / 100.0) / 60.0),
    'waste_per_year_pence', round((waste_num + rework_num) / 6000.0),
    'waste_percent', case when cost_num + rework_num / 100.0 = 0 then 0
      else round((waste_num + rework_num) / (cost_num * 100 + rework_num) * 100) end,
    'rework_hours_per_month', round(rework_min / 6000.0, 2),
    'rework_per_year_pence', round(rework_num / 6000.0),
    'lead_time_minutes', lead,
    'touch_minutes', touch_total,
    'wait_minutes', wait_total,
    'cycle_efficiency_percent', case when lead = 0 then 0 else round(adds * 100.0 / lead, 1) end,
    'handoffs', handoffs,
    'shortlist_threshold', threshold,
    'steps', steps);
end
$$;
revoke all on function public.map_figures(uuid) from public, anon;
grant execute on function public.map_figures(uuid) to authenticated;



-- ---------------------------------------------------------------- the register follows the maps

-- Publishing an "as is" map fills its register row: hours a month (1 dp, the column's own), waste %,
-- cost an hour from the unrounded hours, and the map's own waste a year. The latest published
-- "to be" map's saving against the "as is" map is kept too. Unpublishing clears the map figures.
create function app.refresh_process_from_maps(p_process uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.client_process;
  a uuid;
  b uuid;
  fa jsonb;
  fb jsonb;
begin
  select * into r from public.client_process where id = p_process;
  if r.id is null then return; end if;
  if r.tenant_id is distinct from app.tenant_id()
     and r.tenant_id is distinct from (select g.tenant_id from app.portal_grant() g) then
    return;
  end if;
  select id into a from public.process_map where process_id = r.id and kind = 'as_is' and status = 'published';
  select id into b from public.process_map where process_id = r.id and kind = 'to_be' and status = 'published'
   order by published_on desc, created_at desc limit 1;
  if a is null then
    update public.client_process set map_waste_gbp_year = null, map_saving_gbp_year = null, map_saving_hours_month = null
     where id = r.id;
    return;
  end if;
  fa := public.map_figures(a);
  if b is not null then fb := public.map_figures(b); end if;
  update public.client_process set
    hours_per_month = round((fa ->> 'hours_per_month')::numeric, 1),
    waste_percent = (fa ->> 'waste_percent')::int,
    cost_per_hour_gbp = case when (fa ->> 'minutes_per_month_exact')::numeric = 0 then 0
      else round((fa ->> 'cost_per_year_pence')::numeric * 60 / ((fa ->> 'minutes_per_month_exact')::numeric * 12)) / 100.0 end,
    map_waste_gbp_year = (fa ->> 'waste_per_year_pence')::numeric / 100,
    map_saving_gbp_year = case when fb is null then null
      else ((fa ->> 'cost_per_year_pence')::numeric - (fb ->> 'cost_per_year_pence')::numeric) / 100 end,
    map_saving_hours_month = case when fb is null then null
      else (fa ->> 'hours_per_month')::numeric - (fb ->> 'hours_per_month')::numeric end
   where id = r.id;
end
$$;
revoke all on function app.refresh_process_from_maps(uuid) from public, anon;
-- Checks the tenant itself; save_map_steps (run as the person) calls it.
grant execute on function app.refresh_process_from_maps(uuid) to authenticated;

-- Publishing stamps the date (London "today") unless one is given; any status change refreshes the register.
create function app.stamp_map_published()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_on is null then
    new.published_on := (now() at time zone 'Europe/London')::date;
  end if;
  return new;
end
$$;
create trigger stamp_published before insert or update of status on public.process_map
  for each row execute function app.stamp_map_published();

create function app.process_map_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.refresh_process_from_maps(coalesce(new.process_id, old.process_id));
  return null;
end
$$;
create trigger refresh_register after insert or update of status, published_on or delete on public.process_map
  for each row execute function app.process_map_changed();

-- Save the whole step list at once (REQ-111): lanes and steps are matched by id (new ones have none),
-- anything missing is removed, and branches point at steps by their place in the list ("to": index).
-- Runs as the person, so the Delivery rules and the audit trail apply to every row.
create function public.save_map_steps(p_map uuid, p_lanes jsonb, p_steps jsonb)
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
        measured = coalesce((x ->> 'measured')::boolean, false)
       where id = sid;
    else
      insert into public.map_step (tenant_id, map_id, lane_id, sort, kind, name, touch_minutes, wait_minutes, per_month,
        value, waste_share, wastes, systems, personal_data, pain, hourly_cost, auto_repetitive, auto_rules, auto_digital,
        auto_volume, measured, source_quote, copied_from_step)
      values (mp.tenant_id, p_map, lid, i, x ->> 'kind', x ->> 'name', coalesce((x ->> 'touch_minutes')::int, 0),
        coalesce((x ->> 'wait_minutes')::int, 0), coalesce((x ->> 'per_month')::int, 0), coalesce(x ->> 'value', 'needed'),
        (x ->> 'waste_share')::int,
        coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'wastes') w), '{}'),
        coalesce((select array_agg(w) from jsonb_array_elements_text(x -> 'systems') w), '{}'),
        coalesce((x ->> 'personal_data')::boolean, false), nullif(x ->> 'pain', ''), (x ->> 'hourly_cost')::numeric,
        (x ->> 'auto_repetitive')::int, (x ->> 'auto_rules')::int, (x ->> 'auto_digital')::int, (x ->> 'auto_volume')::int,
        coalesce((x ->> 'measured')::boolean, false), nullif(x ->> 'source_quote', ''),
        (select s.id from public.map_step s where s.id = nullif(x ->> 'copied_from_step', '')::uuid and s.tenant_id = mp.tenant_id))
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
revoke all on function public.save_map_steps(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_map_steps(uuid, jsonb, jsonb) to authenticated;

-- "Make a to be copy" (REQ-115): copies lanes, steps and branches; each step remembers its source.
create function public.copy_process_map(p_map uuid, p_title text)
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
                 auto_volume, measured, source_quote, copied_from_step)
               select s.tenant_id, nid, l.new, s.sort, s.kind, s.name, s.touch_minutes, s.wait_minutes, s.per_month, s.value,
                 s.waste_share, s.wastes, s.systems, s.personal_data, s.pain, s.hourly_cost, s.auto_repetitive, s.auto_rules,
                 s.auto_digital, s.auto_volume, s.measured, s.source_quote, s.id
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
revoke all on function public.copy_process_map(uuid, text) from public, anon;
grant execute on function public.copy_process_map(uuid, text) to authenticated;



-- "Add to AI opportunities": the opportunity remembers the step it came from.
alter table public.ai_opportunity add column map_step_id uuid;
alter table public.ai_opportunity
  add constraint ai_opportunity_map_step_fk foreign key (tenant_id, map_step_id)
  references public.map_step (tenant_id, id) on delete set null (map_step_id);
create unique index ai_opportunity_one_per_step on public.ai_opportunity (map_step_id) where map_step_id is not null;

create function public.add_step_opportunity(p_step uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  s public.map_step;
  org uuid;
  eng uuid;
  proc uuid;
  f jsonb;
  nid uuid;
begin
  select * into s from public.map_step where id = p_step;
  if s.id is null then raise exception 'Step not found' using errcode = 'P0002'; end if;
  select rp.organisation_id, rp.engagement_id, rp.id into org, eng, proc
    from public.process_map m join public.client_process rp on rp.id = m.process_id where m.id = s.map_id;
  select x into f from jsonb_array_elements(public.map_figures(s.map_id) -> 'steps') x where x ->> 'id' = s.id::text;
  select id into nid from public.ai_opportunity where map_step_id = s.id;
  if nid is not null then return nid; end if;
  insert into public.ai_opportunity (tenant_id, organisation_id, engagement_id, process_id, title, value_gbp_year, effort, risk, map_step_id)
  values (s.tenant_id, org, eng, proc, left('Automate: ' || s.name, 200), (f ->> 'cost_per_year_pence')::numeric / 100, 3, 3, s.id)
  returning id into nid;
  return nid;
end
$$;
revoke all on function public.add_step_opportunity(uuid) from public, anon;
grant execute on function public.add_step_opportunity(uuid) to authenticated;


-- ---------------------------------------------------------------- client portal: read, comment, sign off

create table public.map_comment (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  map_id uuid not null,
  step_id uuid,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  by_email text not null check (char_length(by_email) <= 254),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, map_id) references public.process_map (tenant_id, id) on delete cascade,
  foreign key (tenant_id, map_id, step_id) references public.map_step (tenant_id, map_id, id) on delete set null (step_id)
);
select app.apply_spine_rules('public.map_comment', 'append_only');
select app.apply_module_rules('public.map_comment', 'delivery', true);
-- Only the portal functions add comments.
revoke insert on public.map_comment from authenticated;

create table public.map_signoff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  map_id uuid not null,
  by_email text not null check (char_length(by_email) <= 254),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, map_id) references public.process_map (tenant_id, id) on delete cascade
);
select app.apply_spine_rules('public.map_signoff', 'append_only');
select app.apply_module_rules('public.map_signoff', 'delivery', true);
revoke insert on public.map_signoff from authenticated;

-- A cascade from deleting a whole map is the only way these rows go (the map's own delete is audited).
-- block_mutation would also stop the cascade, so it is replaced by a guard that allows it.
drop trigger block_mutation on public.map_comment;
drop trigger block_mutation on public.map_signoff;
create function app.block_unless_map_gone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.process_map where id = old.map_id) then return old; end if;
  if tg_op = 'UPDATE' and new.step_id is null and old.step_id is not null
     and not exists (select 1 from public.map_step where id = old.step_id) then return new; end if;
  raise exception '% is a permanent record: add a correcting row instead', tg_table_name using errcode = 'P0001';
end
$$;
create function app.block_signoff_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.process_map where id = old.map_id) then return old; end if;
  raise exception '% is a permanent record: add a correcting row instead', tg_table_name using errcode = 'P0001';
end
$$;
create trigger block_mutation before update or delete on public.map_comment for each row execute function app.block_unless_map_gone();
create trigger block_mutation before update or delete on public.map_signoff for each row execute function app.block_signoff_change();

-- The map rows a portal client may see: their own company's published maps only.
create function app.portal_map(p_map uuid)
returns public.process_map
language sql
stable
security definer
set search_path = ''
as $$
  select m.* from public.process_map m
    join public.client_process rp on rp.id = m.process_id
    join app.portal_grant() g on g.organisation_id = rp.organisation_id and g.tenant_id = m.tenant_id
   where m.id = p_map and m.status = 'published'
$$;
revoke all on function app.portal_map(uuid) from public, anon, authenticated;

-- Published maps for the signed-in client, read-only, with their figures (REQ-121, REQ-117).
create function public.portal_maps()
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
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'process', rp.name, 'title', m.title, 'kind', m.kind, 'published_on', m.published_on,
      'figures', public.map_figures(m.id),
      'lanes', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'kind', l.kind) order by l.sort), '[]')
                  from public.map_lane l where l.map_id = m.id),
      'steps', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'lane_id', s.lane_id, 'kind', s.kind, 'name', s.name,
                  'touch_minutes', s.touch_minutes, 'wait_minutes', s.wait_minutes, 'per_month', s.per_month,
                  'value', s.value, 'measured', s.measured,
                  'branches', (select coalesce(jsonb_agg(jsonb_build_object('label', b.label, 'share', b.share, 'to', b.to_step_id) order by b.sort), '[]')
                                 from public.map_branch b where b.step_id = s.id)) order by s.sort), '[]')
                  from public.map_step s where s.map_id = m.id),
      'comments', (select coalesce(jsonb_agg(jsonb_build_object('step_id', c.step_id, 'body', c.body, 'by', c.by_email, 'at', c.created_at) order by c.created_at), '[]')
                  from public.map_comment c where c.map_id = m.id),
      'signoffs', (select coalesce(jsonb_agg(jsonb_build_object('by', g.by_email, 'at', g.created_at) order by g.created_at), '[]')
                  from public.map_signoff g where g.map_id = m.id))
      order by rp.name, m.kind, m.created_at)
    from public.process_map m join public.client_process rp on rp.id = m.process_id
   where rp.organisation_id = p.organisation_id and m.tenant_id = p.tenant_id and m.status = 'published'), '[]'::jsonb);
end
$$;
revoke all on function public.portal_maps() from public, anon;
grant execute on function public.portal_maps() to authenticated;

create function public.portal_map_comment(p_map uuid, p_step uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.process_map := app.portal_map(p_map);
begin
  if m.id is null then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_step is not null and not exists (select 1 from public.map_step where id = p_step and map_id = m.id) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  insert into public.map_comment (tenant_id, map_id, step_id, body, by_email)
  values (m.tenant_id, m.id, p_step, btrim(p_body), (select lower(u.email) from auth.users u where u.id = auth.uid()));
end
$$;
revoke all on function public.portal_map_comment(uuid, uuid, text) from public, anon;
grant execute on function public.portal_map_comment(uuid, uuid, text) to authenticated;

-- "This is how it works today" (REQ-122): only on an "as is" map. Ticks the Find gate check
-- "Process maps agreed with the client" on the company's live engagements (REQ-123, T31).
create function public.portal_map_signoff(p_map uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.process_map := app.portal_map(p_map);
  org uuid;
begin
  if m.id is null then raise exception 'Not allowed' using errcode = '42501'; end if;
  if m.kind <> 'as_is' then raise exception 'Only the "as is" map is signed off' using errcode = 'P0001'; end if;
  if exists (select 1 from public.map_signoff where map_id = m.id) then
    raise exception 'This map is already signed off' using errcode = '23505';
  end if;
  perform set_config('app.source', 'portal', true);
  insert into public.map_signoff (tenant_id, map_id, by_email)
  values (m.tenant_id, m.id, (select lower(u.email) from auth.users u where u.id = auth.uid()));
  select organisation_id into org from public.client_process where id = m.process_id;
  -- Tick the Find gate item "Client agrees the descriptions…" on the company's live engagements.
  insert into public.engagement_gate_check (tenant_id, engagement_id, gate_item_id, stage_id, body, note)
  select m.tenant_id, e.id, i.id, i.stage_id, i.body,
         'Ticked by the client''s sign-off of the process map "' || m.title || '" on '
         || to_char(now() at time zone 'Europe/London', 'DD Mon YYYY HH24:MI')
    from public.engagement e
    join public.framework_gate_item i on i.tenant_id = e.tenant_id
   where e.tenant_id = m.tenant_id and e.organisation_id = org and e.archived_at is null
     and e.status in ('active', 'on_hold') and i.body ilike 'Client agrees the descriptions%'
  on conflict (engagement_id, gate_item_id) do nothing;
end
$$;
revoke all on function public.portal_map_signoff(uuid) from public, anon;
grant execute on function public.portal_map_signoff(uuid) to authenticated;


-- ---------------------------------------------------------------- the client's waste and savings tiles follow the maps

-- As before (20261214160000_client_portal), with each process's map figures added, so the portal's
-- "Waste found" uses the published map's own waste and "Savings made" includes "to be" map savings.
create or replace function public.portal_view()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g record;
  engs uuid[];
begin
  select * into g from app.portal_grant();
  if g.id is null then
    return null;
  end if;
  select coalesce(array_agg(e.id), '{}') into engs
    from public.engagement e
    where e.tenant_id = g.tenant_id and e.organisation_id = g.organisation_id
      and e.archived_at is null and e.status in ('proposed', 'active', 'on_hold', 'closed');

  return jsonb_build_object(
    'organisation', (select jsonb_build_object('name', o.name)
                       from public.organisation o where o.tenant_id = g.tenant_id and o.id = g.organisation_id),
    'first_name', (select c.first_name from public.contact c where c.tenant_id = g.tenant_id and c.id = g.contact_id),
    'framework', (select jsonb_build_object('name', s.name, 'credits_per_hour', s.credits_per_hour,
                                            'low_balance_percent', s.low_balance_percent)
                    from public.framework_setting s where s.tenant_id = g.tenant_id),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'name', s.name)
                                         order by s.position)
                          from public.framework_stage s where s.tenant_id = g.tenant_id), '[]'),
    'gate_items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'stage_id', i.stage_id))
                              from public.framework_gate_item i where i.tenant_id = g.tenant_id), '[]'),
    'engagements', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'ref', e.ref, 'title', e.title,
                                'status', e.status, 'billing_mode', e.billing_mode) order by e.ref)
                               from public.engagement e where e.tenant_id = g.tenant_id and e.id = any (engs)), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'engagement_id', t.engagement_id,
                          'stage_id', t.stage_id, 'name', t.name, 'duration_days', t.duration_days,
                          'percent_complete', t.percent_complete, 'credits', t.credits,
                          'completed_on', t.completed_on))
                         from public.programme_task t where t.tenant_id = g.tenant_id and t.engagement_id = any (engs)), '[]'),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', k.engagement_id, 'gate_item_id', k.gate_item_id))
                          from public.engagement_gate_check k
                          where k.tenant_id = g.tenant_id and k.engagement_id = any (engs) and k.gate_item_id is not null), '[]'),
    'time', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', x.engagement_id, 'task_id', x.task_id,
                         'work_date', x.work_date, 'minutes', x.minutes, 'billable', x.billable))
                        from public.time_entry x where x.tenant_id = g.tenant_id and x.engagement_id = any (engs)), '[]'),
    'ledger', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'credits', l.credits,
                           'occurred_on', l.occurred_on, 'expires_on', l.expires_on) order by l.occurred_on, l.created_at)
                          from public.credit_ledger l
                          where l.tenant_id = g.tenant_id and l.organisation_id = g.organisation_id), '[]'),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'held_on', d.held_on,
                             'answers', coalesce((select jsonb_agg(jsonb_build_object('category', a.category, 'score', a.score))
                                                    from public.discovery_answer a
                                                    where a.tenant_id = g.tenant_id and a.session_id = d.id), '[]'))
                             order by d.held_on desc, d.created_at desc)
                            from public.discovery_session d
                            where d.tenant_id = g.tenant_id and d.organisation_id = g.organisation_id), '[]'),
    'processes', coalesce((select jsonb_agg(jsonb_build_object('hours_per_month', p.hours_per_month,
                              'cost_per_hour_gbp', p.cost_per_hour_gbp, 'waste_percent', p.waste_percent,
                              'map_waste_gbp_year', p.map_waste_gbp_year, 'map_saving_gbp_year', p.map_saving_gbp_year,
                              'map_saving_hours_month', p.map_saving_hours_month))
                             from public.client_process p
                             where p.tenant_id = g.tenant_id and p.organisation_id = g.organisation_id), '[]'),
    'compliance', coalesce((select jsonb_agg(jsonb_build_object('rag', c.rag))
                              from public.client_compliance_item c
                              where c.tenant_id = g.tenant_id and c.organisation_id = g.organisation_id), '[]'),
    'trials', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title,
                           'hours_saved_month', r.hours_saved_month, 'gbp_saved_month', r.gbp_saved_month)
                           order by r.measured_on)
                          from public.trial_result r
                          where r.tenant_id = g.tenant_id and r.organisation_id = g.organisation_id
                            and r.decision = 'embed'), '[]'),
    'signoffs', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', s.engagement_id, 'stage_id', s.stage_id,
                             'kind', s.kind, 'signed_name', s.signed_name, 'created_at', s.created_at)
                             order by s.seq)
                            from public.gate_signoff s where s.tenant_id = g.tenant_id and s.engagement_id = any (engs)), '[]')
  );
end
$$;
revoke all on function public.portal_view() from public, anon, authenticated;
grant execute on function public.portal_view() to authenticated;
