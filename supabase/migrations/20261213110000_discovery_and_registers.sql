-- Discovery mode and client registers (FORGE phases 3 and 4), plus a client folder link.
--
-- Discovery: a bank of questions (admins edit it in Settings) in three categories: process,
-- compliance and AI. A discovery session with a client scores each question 0 to 4; the scores
-- make the Bridge Score (0-100 per category and overall) and suggest where to start.
-- Registers: what we learn about a client's business as the work goes on: their processes (with
-- the waste costed in pounds), compliance items (red, amber, green), AI opportunities (value,
-- effort, risk) and trial results (hours and pounds saved).

-- Client folder (e.g. the client's folder in Google Drive). Engagements already have one.
alter table public.organisation
  add column folder_url text check (folder_url ~ '^https://' and char_length(folder_url) <= 500);

-- ---------------------------------------------------------------------------------------------
-- Discovery
create table public.discovery_question (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  category text not null check (category in ('process', 'compliance', 'ai')),
  body text not null check (char_length(body) between 1 and 300),
  guidance text check (char_length(guidance) <= 500),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id)
);
create index discovery_question_order_idx on public.discovery_question (tenant_id, category, sort_order);
comment on table public.discovery_question is 'The discovery question bank (admins edit it).';
select app.apply_spine_rules('public.discovery_question', 'admin');

create table public.discovery_session (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  engagement_id uuid,
  held_on date not null,
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id)
    references public.engagement (tenant_id, id) on delete set null (engagement_id)
);
create index discovery_session_org_idx on public.discovery_session (tenant_id, organisation_id, held_on);
comment on table public.discovery_session is 'A discovery call or workshop with a client.';
select app.apply_spine_rules('public.discovery_session', 'standard');

-- One answer per question per session. The question's wording and category are copied so the
-- record still reads correctly if the bank changes later.
create table public.discovery_answer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  session_id uuid not null,
  question_id uuid,
  category text not null check (category in ('process', 'compliance', 'ai')),
  body text not null check (char_length(body) between 1 and 300),
  score smallint check (score between 0 and 4),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (session_id, question_id),
  foreign key (tenant_id, session_id) references public.discovery_session (tenant_id, id) on delete cascade,
  foreign key (tenant_id, question_id)
    references public.discovery_question (tenant_id, id) on delete set null (question_id)
);
create index discovery_answer_session_idx on public.discovery_answer (tenant_id, session_id);
comment on table public.discovery_answer is 'A scored answer (0-4) in a discovery session.';
select app.apply_spine_rules('public.discovery_answer', 'standard');

-- ---------------------------------------------------------------------------------------------
-- Registers
create table public.client_process (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  engagement_id uuid,
  name text not null check (char_length(name) between 1 and 200),
  owner_name text check (char_length(owner_name) <= 120),
  description text check (char_length(description) <= 5000),
  hours_per_month numeric(8, 1) check (hours_per_month between 0 and 100000),
  cost_per_hour_gbp numeric(8, 2) check (cost_per_hour_gbp between 0 and 10000),
  waste_percent smallint check (waste_percent between 0 and 100),
  status text not null default 'mapped' check (status in ('mapped', 'improving', 'improved')),
  document_url text check (document_url ~ '^https://' and char_length(document_url) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id)
    references public.engagement (tenant_id, id) on delete set null (engagement_id)
);
create index client_process_org_idx on public.client_process (tenant_id, organisation_id);
comment on table public.client_process is 'A client''s documented processes, with the waste costed.';
select app.apply_spine_rules('public.client_process', 'standard');

create table public.client_compliance_item (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  engagement_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  area text check (char_length(area) <= 80),
  rag text not null default 'amber' check (rag in ('red', 'amber', 'green')),
  due_on date,
  owner_name text check (char_length(owner_name) <= 120),
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id)
    references public.engagement (tenant_id, id) on delete set null (engagement_id)
);
create index client_compliance_item_org_idx on public.client_compliance_item (tenant_id, organisation_id);
comment on table public.client_compliance_item is 'A client''s compliance findings, rated red, amber or green.';
select app.apply_spine_rules('public.client_compliance_item', 'standard');

create table public.ai_opportunity (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  engagement_id uuid,
  process_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 5000),
  value_gbp_year numeric(12, 2) check (value_gbp_year between 0 and 100000000),
  effort smallint check (effort between 1 and 5),
  risk smallint check (risk between 1 and 5),
  status text not null default 'idea'
    check (status in ('idea', 'shortlisted', 'trial', 'embedded', 'dropped')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, engagement_id)
    references public.engagement (tenant_id, id) on delete set null (engagement_id),
  foreign key (tenant_id, process_id)
    references public.client_process (tenant_id, id) on delete set null (process_id)
);
create index ai_opportunity_org_idx on public.ai_opportunity (tenant_id, organisation_id);
comment on table public.ai_opportunity is 'Ideas for AI or automation at a client, scored on value, effort and risk.';
select app.apply_spine_rules('public.ai_opportunity', 'standard');

create table public.trial_result (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  opportunity_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  measured_on date not null,
  hours_saved_month numeric(8, 1) check (hours_saved_month between -100000 and 100000),
  gbp_saved_month numeric(12, 2) check (gbp_saved_month between -10000000 and 10000000),
  decision text not null default 'pending' check (decision in ('pending', 'embed', 'change', 'stop')),
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id) on delete cascade,
  foreign key (tenant_id, opportunity_id)
    references public.ai_opportunity (tenant_id, id) on delete set null (opportunity_id)
);
create index trial_result_org_idx on public.trial_result (tenant_id, organisation_id);
comment on table public.trial_result is 'Measured results of a trial (Gauge), in hours and pounds.';
select app.apply_spine_rules('public.trial_result', 'standard');

-- ---------------------------------------------------------------------------------------------
-- The starting question bank. Safe to run twice.
create function app.seed_discovery(tenant uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  q record;
begin
  if exists (select 1 from public.discovery_question where tenant_id = tenant) then
    return;
  end if;
  for q in
    select * from (values
      ('process', 1, 'Are your main processes written down, and do people follow them?', '0 nothing written; 2 some, often out of date; 4 written, current and followed'),
      ('process', 2, 'Do you know how long your routine admin takes each week?', '0 no idea; 2 a rough feel; 4 measured'),
      ('process', 3, 'How much re-keying of the same information happens between systems?', '0 a lot; 2 some; 4 almost none'),
      ('process', 4, 'When something goes wrong, is it clear who owns fixing it?', '0 never; 2 sometimes; 4 always'),
      ('process', 5, 'Do you review and improve processes on a regular basis?', '0 never; 2 when things break; 4 on a schedule'),
      ('compliance', 1, 'Do you know what personal data you hold and where it is kept?', '0 no; 2 partly; 4 a current record'),
      ('compliance', 2, 'Are the UK GDPR basics in place (ICO fee, privacy notice, lawful basis)?', '0 none; 2 some; 4 all'),
      ('compliance', 3, 'Are the Cyber Essentials basics in place (updates, MFA, backups, admin rights)?', '0 none; 2 some; 4 certified or equivalent'),
      ('compliance', 4, 'Is there a policy on staff use of AI tools?', '0 no, and tools are in use; 2 informal; 4 written and followed'),
      ('compliance', 5, 'Are sector rules or customer contract terms understood and tracked?', '0 no; 2 partly; 4 tracked with owners'),
      ('ai', 1, 'Are people already using AI tools at work?', '0 no; 2 a few, informally; 4 widely, with guidance'),
      ('ai', 2, 'Is the information AI would need held digitally and reasonably tidy?', '0 paper or scattered; 2 mixed; 4 digital and organised'),
      ('ai', 3, 'Can you name tasks that are repetitive, rules-based or text-heavy?', '0 none come to mind; 2 a few; 4 a clear list'),
      ('ai', 4, 'Is there someone with the time and interest to own a trial?', '0 no; 2 maybe; 4 yes, named'),
      ('ai', 5, 'Would leaders back a small, measured trial this quarter?', '0 no; 2 undecided; 4 yes, with budget')
    ) as v (category, sort_order, body, guidance)
  loop
    insert into public.discovery_question (tenant_id, category, sort_order, body, guidance)
    values (tenant, q.category, q.sort_order, q.body, q.guidance);
  end loop;
end
$$;
revoke all on function app.seed_discovery(uuid) from public, anon, authenticated;

create function app.seed_discovery_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.seed_discovery(new.id);
  return new;
end
$$;
revoke all on function app.seed_discovery_for_new_tenant() from public, anon, authenticated;
create trigger seed_discovery after insert on public.tenant
  for each row execute function app.seed_discovery_for_new_tenant();

select set_config('app.source', 'system', true);
select app.seed_discovery(id) from public.tenant;
