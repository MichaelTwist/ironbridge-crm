-- New tenants start with FORGE's proper task weights.
--
-- The phase 1 seed (20261213090000) inserts the standard tasks before task credits existed, so a
-- brand-new tenant got the column default of 1 credit on every task. Existing tenants were put
-- right by 20261213100000. From now on, a new tenant's tasks start at one credit per day of work
-- (at least 1), the same rule as CRM-DEC-001 D8. Nothing changes for tenants that already exist.

create or replace function app.seed_framework_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.seed_framework(new.id);
  update public.framework_task_template
     set credits = greatest(duration_days, 1)
   where tenant_id = new.id;
  return new;
end
$$;
revoke all on function app.seed_framework_for_new_tenant() from public, anon, authenticated;
