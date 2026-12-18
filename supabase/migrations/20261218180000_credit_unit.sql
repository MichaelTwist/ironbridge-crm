-- Charging in whole Ingots, with a per-client charging unit (Mike, 18 Dec 2026: "not charge 0.5 -
-- minimum 1.0. But I want to be able to change that per client").
--
--   * framework_setting.default_credit_unit: the smallest amount any one charge is rounded up to.
--     Starts at 1, so a 20-minute entry or a half-Ingot task draws 1 Ingot.
--   * organisation.credit_unit: a client's own unit. Empty means the default; 0.5 lets one client
--     be charged by the half Ingot again. Rounding happens in lib/credits.ts (roundToUnit), per
--     billable time entry (time engagements) and per task allocation (fixed engagements).
--   * Checklist items stop carrying their own half Ingots. Their weight is folded into each
--     stage's closing task, rounded up to a whole Ingot (Mike chose this on 18 Dec 2026), so full
--     FORGE goes from 50 to 51 Ingots (£5,100). Engagements already set up keep their allocations.

alter table public.framework_setting
  add column default_credit_unit numeric(3, 1) not null default 1
    check (default_credit_unit between 0.1 and 10);
comment on column public.framework_setting.default_credit_unit is
  'Every charge is rounded up to a whole number of these (per time entry or task). 1 = whole credits.';

alter table public.organisation
  add column credit_unit numeric(3, 1) check (credit_unit between 0.1 and 10);
comment on column public.organisation.credit_unit is
  'This client''s charging unit; null means framework_setting.default_credit_unit.';

-- ---------------------------------------------------------------- fold checklist weights into the stages

-- For one tenant: each stage's checklist credits, rounded up to whole credits, are added to the
-- stage's closing task (its last standard task), and the checklist items go to zero.
create function app.fold_gate_credits(tenant uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  st record;
begin
  for st in
    select g.stage_id, ceil(sum(g.credits)) as extra
      from public.framework_gate_item g
     where g.tenant_id = tenant and g.credits > 0
     group by g.stage_id
  loop
    update public.framework_task_template t
       set credits = t.credits + st.extra
     where t.id = (select x.id from public.framework_task_template x
                    where x.tenant_id = tenant and x.stage_id = st.stage_id
                    order by x.sort_order desc, x.created_at desc limit 1);
    if found then
      update public.framework_gate_item set credits = 0
       where tenant_id = tenant and stage_id = st.stage_id;
    end if;
  end loop;
end
$$;
revoke all on function app.fold_gate_credits(uuid) from public, anon, authenticated;

-- New tenants: runs after the framework and compliance seeds (triggers fire in name order). The
-- seeds still give checklist items their half credit (the column default), and this folds it.
create function app.fold_gate_credits_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.fold_gate_credits(new.id);
  return new;
end
$$;
revoke all on function app.fold_gate_credits_for_new_tenant() from public, anon, authenticated;
create trigger zzz_fold_gate_credits after insert on public.tenant
  for each row execute function app.fold_gate_credits_for_new_tenant();

select app.fold_gate_credits(id) from public.tenant;

-- ---------------------------------------------------------------- the portal needs the client's unit

-- As before (20261215120000_process_maps), with the client's charging unit added to 'framework'.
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
                                            'low_balance_percent', s.low_balance_percent,
                                            'credit_unit', coalesce(o.credit_unit, s.default_credit_unit))
                    from public.framework_setting s
                    join public.organisation o on o.tenant_id = g.tenant_id and o.id = g.organisation_id
                   where s.tenant_id = g.tenant_id),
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

-- ---------------------------------------------------------------- only admins set how a client is charged

-- Members can edit a client's details, but its charging unit is pricing, so it is admin-only.
create function app.guard_organisation_credit_unit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.credit_unit is distinct from (case when tg_op = 'UPDATE' then old.credit_unit end)
     and auth.uid() is not null and not app.is_admin() then
    raise exception 'Only an admin can change how a client is charged' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function app.guard_organisation_credit_unit() from public, anon, authenticated;
create trigger guard_credit_unit before insert or update of credit_unit on public.organisation
  for each row execute function app.guard_organisation_credit_unit();
