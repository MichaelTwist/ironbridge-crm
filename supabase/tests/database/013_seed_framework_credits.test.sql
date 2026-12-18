-- A new tenant's standard FORGE tasks start at one credit per day (at least 1), and since
-- 20261218180000 each stage's closing task also carries its checklist's weight. Fictional data only.
begin;
select plan(3);

insert into public.tenant (id, tenant_id, name, slug) values
  ('c0000000-0000-4000-8000-000000000000', 'c0000000-0000-4000-8000-000000000000', 'Tenant C', 'tenant-c');

select ok(
  (select count(*) > 0 from public.framework_task_template where tenant_id = 'c0000000-0000-4000-8000-000000000000'),
  'a new tenant is seeded with standard tasks'
);
select is(
  (select count(*)::int from public.framework_task_template
    where tenant_id = 'c0000000-0000-4000-8000-000000000000'
      and credits < greatest(duration_days, 1)),
  0,
  'every seeded task is weighted at its days, at least 1 (closing tasks also carry the checklist)'
);
select is(
  (select sum(credits) from public.framework_task_template where tenant_id = 'c0000000-0000-4000-8000-000000000000'),
  51.0,
  'the standard FORGE tasks come to 51 credits (36, plus each stage''s checklist rounded up)'
);

select * from finish();
rollback;
