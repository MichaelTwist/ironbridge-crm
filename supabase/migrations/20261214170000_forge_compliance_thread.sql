-- A compliance thread through FORGE (Mike, 14 Dec 2026): a compliance screen in Find, then a
-- matching compliance action at every later gate, covering AI regulation (UK regulators' AI
-- principles and UK GDPR; the EU AI Act where the client sells into the EU) and ISO/IEC 42001
-- (AI management system). It applies to the client's whole organisation, not one process.
--
-- These are ordinary template rows: admins can reword, re-weight or remove them in Settings.
-- Existing tenants get them now; new tenants get them when created. Engagements that already
-- applied the framework are unchanged (Apply adds the template to an engagement once).
--
-- Weight added: 1 task credit + 5 checklist items at 0.5 = 3.5 credits (full FORGE 50 = £5,000).

create function app.seed_compliance_thread(tenant uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  st record;
  item record;
begin
  -- Standard task in Find: the compliance screen.
  select id into st from public.framework_stage where tenant_id = tenant and position = 1;
  if st.id is not null and not exists (
       select 1 from public.framework_task_template
       where tenant_id = tenant and stage_id = st.id and name like 'Compliance screen%') then
    insert into public.framework_task_template (tenant_id, stage_id, name, duration_days, credits, sort_order)
    values (tenant, st.id, 'Compliance screen: AI in use, data and the rules that apply', 1, 1,
            coalesce((select max(sort_order) + 1 from public.framework_task_template
                      where tenant_id = tenant and stage_id = st.id), 0));
  end if;

  -- One checklist item per stage.
  for item in
    select * from (values
      (1, 'Compliance screen done: AI already in use listed (staff tools and suppliers), rules that apply noted, red flags raised'),
      (2, 'AI policy, an accountable owner and an AI risk register in place, each AI use given a risk level (ISO/IEC 42001)'),
      (3, 'Each chosen idea checked against the rules that apply, with a DPIA where personal data is involved'),
      (4, 'Trial added to the AI register with its controls, human oversight and a route for reporting problems'),
      (5, 'AI register, records and staff AI training handed over, with a date set to review them')
    ) as v(position, body)
  loop
    select id into st from public.framework_stage where tenant_id = tenant and position = item.position;
    if st.id is not null and not exists (
         select 1 from public.framework_gate_item
         where tenant_id = tenant and stage_id = st.id and body = item.body) then
      insert into public.framework_gate_item (tenant_id, stage_id, body, duration_days, credits, sort_order)
      values (tenant, st.id, item.body, 0, 0.5,
              coalesce((select max(sort_order) + 1 from public.framework_gate_item
                        where tenant_id = tenant and stage_id = st.id), 0));
    end if;
  end loop;

  -- Two discovery questions, so the Bridge Score reflects AI governance too.
  insert into public.discovery_question (tenant_id, category, body, guidance, sort_order)
  select tenant, 'compliance', q.body, q.guidance,
         coalesce((select max(sort_order) from public.discovery_question
                   where tenant_id = tenant and category = 'compliance'), 0) + q.n
  from (values
    (1, 'Do you know every place AI is used in the business, including inside suppliers'' software?',
        '0 no idea; 2 partly; 4 a current list with owners'),
    (2, 'Is someone accountable for AI risks, with a register and checks (as ISO/IEC 42001 expects)?',
        '0 no; 2 informal; 4 named owner, register and regular review')
  ) as q(n, body, guidance)
  where exists (select 1 from public.discovery_question where tenant_id = tenant)
    and not exists (select 1 from public.discovery_question d where d.tenant_id = tenant and d.body = q.body);
end
$$;
revoke all on function app.seed_compliance_thread(uuid) from public, anon, authenticated;

-- New tenants: after FORGE and the discovery questions are seeded (triggers run in name order).
create function app.seed_compliance_thread_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.seed_compliance_thread(new.id);
  return new;
end
$$;
revoke all on function app.seed_compliance_thread_for_new_tenant() from public, anon, authenticated;
create trigger zz_seed_compliance_thread after insert on public.tenant
  for each row execute function app.seed_compliance_thread_for_new_tenant();

-- Existing tenants now.
select set_config('app.source', 'system', true);
select app.seed_compliance_thread(id) from public.tenant;
