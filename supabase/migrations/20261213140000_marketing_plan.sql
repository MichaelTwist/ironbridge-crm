-- The marketing plan: dated activities (content, campaigns, events, milestones) and the build
-- list (website pages, templates, CRM features), grouped into workstreams. Each activity has a
-- short ref (e.g. MKT-001) so a plan written elsewhere can be loaded from a CSV file and loaded
-- again later to update it (lib/marketing-plan.ts). An activity can be linked to a campaign, so a
-- planned email send and the real one sit together.

create table public.marketing_plan (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null check (char_length(name) between 1 and 200),
  summary text check (char_length(summary) <= 4000),
  starts_on date,
  ends_on date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
comment on table public.marketing_plan is 'A marketing plan: goals and a dated schedule of activities.';
select app.apply_spine_rules('public.marketing_plan', 'standard');

create table public.marketing_item (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  plan_id uuid not null,
  ref text not null check (ref ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$'),
  workstream text check (char_length(workstream) <= 60),
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'task'
    check (kind in ('task', 'content', 'campaign', 'event', 'milestone', 'build')),
  channel text check (channel in ('website', 'linkedin', 'email', 'events', 'pr', 'partners', 'print', 'other')),
  start_on date,
  due_on date,
  owner_id uuid,
  owner_name text check (char_length(owner_name) <= 100),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'done', 'blocked', 'dropped')),
  depends_on text[] not null default '{}' check (cardinality(depends_on) <= 20),
  notes text check (char_length(notes) <= 2000),
  link_url text check (link_url ~ '^https://' and char_length(link_url) <= 500),
  campaign_id uuid,
  done_on date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, plan_id, ref),
  check (start_on is null or due_on is null or due_on >= start_on),
  foreign key (tenant_id, plan_id) references public.marketing_plan (tenant_id, id) on delete cascade,
  foreign key (tenant_id, owner_id) references public.app_user (tenant_id, id),
  foreign key (tenant_id, campaign_id) references public.campaign (tenant_id, id) on delete set null (campaign_id)
);
create index marketing_item_due_idx on public.marketing_item (tenant_id, due_on);
create index marketing_item_plan_idx on public.marketing_item (tenant_id, plan_id, workstream);
comment on table public.marketing_item is 'An activity or build task in a marketing plan.';
select app.apply_spine_rules('public.marketing_item', 'standard');

-- done_on: the London date an item was marked done, kept while it stays done.
create function app.stamp_marketing_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'done' then
    new.done_on := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    new.done_on := old.done_on;
  else
    new.done_on := (now() at time zone 'Europe/London')::date;
  end if;
  return new;
end
$$;
revoke all on function app.stamp_marketing_done() from public, anon, authenticated;
create trigger stamp_marketing_done before insert or update of status, done_on
  on public.marketing_item for each row execute function app.stamp_marketing_done();
