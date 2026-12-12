-- The Monday progress report. Every Monday at 7am UK time, pg_cron asks the weekly-report Edge
-- Function to build the report for each tenant (lib/weekly-report.ts), keep it here, and email it
-- to the alert address in Settings. The function's address and a shared secret live in Vault, as
-- for enquiry alerts; the secret is generated here so no person copies it.

-- 1. When a task reached 100%, so the report can say what finished last week. Kept by a trigger:
--    set (London date) when a task reaches 100%, kept while it stays there, cleared below 100%.
alter table public.programme_task add column completed_on date;
comment on column public.programme_task.completed_on is 'London date the task reached 100% (set by trigger).';

create function app.stamp_task_completed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.percent_complete < 100 then
    new.completed_on := null;
  elsif tg_op = 'UPDATE' and old.percent_complete = 100 then
    new.completed_on := old.completed_on;
  else
    new.completed_on := (now() at time zone 'Europe/London')::date;
  end if;
  return new;
end
$$;
revoke all on function app.stamp_task_completed() from public, anon, authenticated;
create trigger stamp_task_completed before insert or update of percent_complete, completed_on
  on public.programme_task for each row execute function app.stamp_task_completed();

-- Tasks already at 100% get the date they were last changed (without the trigger, which would
-- give them today's date).
select set_config('app.source', 'system', true);
alter table public.programme_task disable trigger stamp_task_completed;
update public.programme_task
   set completed_on = (updated_at at time zone 'Europe/London')::date
 where percent_complete = 100;
alter table public.programme_task enable trigger stamp_task_completed;

-- 2. Whether to email the report (Settings; admins only, like the other alert settings).
alter table public.alert_setting add column report_email_on boolean not null default true;

-- 3. The stored reports. Everyone in the tenant reads them; only the Edge Function writes them.
create table public.weekly_report (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  week_start date not null check (extract(isodow from week_start) = 1),
  report_date date not null,
  report jsonb not null,
  red integer not null default 0,
  amber integer not null default 0,
  green integer not null default 0,
  emailed_at timestamptz,
  emailed_to text check (char_length(emailed_to) <= 254),
  email_error text check (char_length(email_error) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, week_start)
);
create index weekly_report_week_idx on public.weekly_report (tenant_id, week_start desc);
comment on table public.weekly_report is 'Monday progress reports, one per tenant per week (lib/weekly-report.ts).';
select app.apply_spine_rules('public.weekly_report', 'standard');
-- Read-only for signed-in users: the report is a record of what was sent.
drop policy weekly_report_insert_own_tenant on public.weekly_report;
drop policy weekly_report_update_own_tenant on public.weekly_report;
drop policy weekly_report_delete_own_tenant on public.weekly_report;
revoke insert, update, delete on table public.weekly_report from authenticated;

-- 4. The Edge Function's database calls. Service role only; audited as 'system'.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'weekly_report_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'weekly_report_secret',
      'Shared secret between the weekly report schedule and the weekly-report Edge Function');
  end if;
end
$$;

create function public.check_weekly_report_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'weekly_report_secret'),
    false)
$$;
revoke all on function public.check_weekly_report_secret(text) from public, anon, authenticated;
grant execute on function public.check_weekly_report_secret(text) to service_role;

-- Keeps this week's report (a re-run the same week replaces it) and returns its id.
create function public.record_weekly_report(
  p_tenant uuid,
  p_week_start date,
  p_report_date date,
  p_report jsonb,
  p_red integer,
  p_amber integer,
  p_green integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid uuid;
begin
  perform set_config('app.source', 'system', true);
  insert into public.weekly_report (tenant_id, week_start, report_date, report, red, amber, green)
  values (p_tenant, p_week_start, p_report_date, p_report, p_red, p_amber, p_green)
  on conflict (tenant_id, week_start) do update
    set report_date = excluded.report_date, report = excluded.report, red = excluded.red,
        amber = excluded.amber, green = excluded.green
  returning id into rid;
  return rid;
end
$$;
revoke all on function public.record_weekly_report(uuid, date, date, jsonb, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.record_weekly_report(uuid, date, date, jsonb, integer, integer, integer)
  to service_role;

create function public.record_weekly_report_email(
  p_id uuid,
  p_emailed_at timestamptz,
  p_emailed_to text,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.source', 'system', true);
  update public.weekly_report
     set emailed_at = coalesce(p_emailed_at, emailed_at),
         emailed_to = coalesce(left(p_emailed_to, 254), emailed_to),
         email_error = left(p_error, 500)
   where id = p_id;
end
$$;
revoke all on function public.record_weekly_report_email(uuid, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.record_weekly_report_email(uuid, timestamptz, text, text)
  to service_role;

-- 5. The schedule. pg_cron runs in UTC, so it fires at 06:00 and 07:00 UTC on Mondays and the
--    function goes ahead only when it is 7am in London (06:00 UTC in summer, 07:00 in winter).
--    With no address in Vault ('weekly_report_url') this does nothing.
create extension if not exists pg_cron;

create function app.request_weekly_report()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  fn_secret text;
begin
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'weekly_report_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'weekly_report_secret';
  if fn_url is null or fn_secret is null then
    return;
  end if;
  perform net.http_post(
    url := fn_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-report-secret', fn_secret),
    timeout_milliseconds := 60000
  );
end
$$;
revoke all on function app.request_weekly_report() from public, anon, authenticated;

select cron.schedule('weekly-progress-report', '0 6,7 * * 1', 'select app.request_weekly_report()');
