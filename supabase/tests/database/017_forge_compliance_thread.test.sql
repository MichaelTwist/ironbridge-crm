-- The compliance thread through FORGE (fictional data only).
begin;
select plan(5);

insert into public.tenant (id, tenant_id, name, slug) values
  ('d0000000-0000-4000-8000-000000000000', 'd0000000-0000-4000-8000-000000000000', 'Tenant D', 'tenant-d');

select is((select count(*)::int from public.framework_task_template t join public.framework_stage s on s.id = t.stage_id
  where t.tenant_id = 'd0000000-0000-4000-8000-000000000000' and s.position = 1 and t.name like 'Compliance screen%'), 1,
  'a new tenant''s Find stage has the compliance screen');
select is((select count(distinct s.position)::int from public.framework_gate_item g join public.framework_stage s on s.id = g.stage_id
  where g.tenant_id = 'd0000000-0000-4000-8000-000000000000'
    and (g.body like '%AI register%' or g.body like 'Compliance screen%' or g.body like '%ISO/IEC 42001%' or g.body like '%DPIA%')), 5,
  'every stage has a compliance checklist item');
select is((select sum(credits) from public.framework_task_template where tenant_id = 'd0000000-0000-4000-8000-000000000000')
  + (select sum(credits) from public.framework_gate_item where tenant_id = 'd0000000-0000-4000-8000-000000000000'), 51.0,
  'the full framework weighs 51 credits (checklist weight folded into the stages)');
select is((select count(*)::int from public.discovery_question where tenant_id = 'd0000000-0000-4000-8000-000000000000'
  and category = 'compliance'), 7, 'discovery has two AI governance questions added');

select app.seed_compliance_thread('d0000000-0000-4000-8000-000000000000');

select is((select count(*)::int from public.framework_gate_item where tenant_id = 'd0000000-0000-4000-8000-000000000000'), 28,
  'running it again adds nothing twice');

select * from finish();
rollback;
