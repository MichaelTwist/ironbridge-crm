-- "What to build next" tests (run with: supabase test db). Rolled back at the end. Fictional data only.
-- Built and tested first in the build-from-spec trial (run 3, CRM-REP-003).
begin;
select plan(38);

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.viewer@example.com', now(), '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', now(), '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}'),
  ('cccccccc-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'jo.baker@example.com', now(), '{}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'A Viewer', 'a.viewer@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000003', 'viewer'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Bakery Example Ltd'),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Freight Example Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name, email) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Jo', 'Baker', 'jo.baker@example.com');
insert into public.engagement (id, tenant_id, ref, title, organisation_id, status) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-911', 'Bakery job', 'a2000000-0000-4000-8000-000000000001', 'active'),
  ('a4000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'ENG-2026-912', 'Freight job', 'a2000000-0000-4000-8000-000000000002', 'active');
insert into public.client_process (id, tenant_id, organisation_id, engagement_id, name) values
  ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'Order to invoice'),
  ('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000002', 'Quote to job');
-- Portal access straight into the table (the invite flow is tested in 016).
alter table public.portal_access disable trigger user;
insert into public.portal_access (id, tenant_id, organisation_id, contact_id, email) values
  ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'jo.baker@example.com');
alter table public.portal_access enable trigger user;

create function pg_temp.staff(uid uuid, tenant uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;
create function pg_temp.client() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000001',
    'role', 'authenticated', 'aal', 'aal2', 'email', 'jo.baker@example.com', 'app_metadata', '{}'::json)::text, true);
  set local role authenticated;
$$;
create function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function pg_temp.affected(text) to authenticated;
create function pg_temp.fig(m uuid, k text) returns text language sql as $$ select public.map_figures(m) ->> k $$;
grant execute on function pg_temp.fig(uuid, text) to authenticated;

-- 1. A member builds the maps through save_map_steps, as the screen does.
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.process_map (id, tenant_id, process_id, kind, title) values
  ('a7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'as_is', 'Order to invoice: as is'),
  ('a7000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000002', 'as_is', 'Quote to job: as is'),
  ('a7000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000002', 'to_be', 'Quote to job: to be');
select lives_ok($$select public.save_map_steps('a7000000-0000-4000-8000-000000000001', '[{"name": "Shop counter assistant", "kind": "role", "hourly_cost": 14}, {"name": "Office manager", "kind": "role", "hourly_cost": 18}, {"name": "Production lead", "kind": "role", "hourly_cost": 16}]'::jsonb, '[{"id": null, "lane": 0, "kind": "start", "name": "Wholesale order arrives by phone or email", "touch_minutes": 0, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 0, "kind": "task", "name": "Write the order on the paper pad", "touch_minutes": 6, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": 50, "wastes": ["extra_processing"], "systems": ["Paper order pad"], "personal_data": true, "pain": "Handwriting is hard to read later", "hourly_cost": null, "auto_repetitive": 5, "auto_rules": 4, "auto_digital": 2, "auto_volume": 5, "measured": false, "branches": []}, {"id": null, "lane": 0, "kind": "wait", "name": "Pad collected at the end of the day", "touch_minutes": 0, "wait_minutes": 240, "per_month": 120, "value": "waste", "waste_share": null, "wastes": ["waiting"], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Type the order into the order spreadsheet", "touch_minutes": 5, "wait_minutes": 0, "per_month": 120, "value": "waste", "waste_share": null, "wastes": ["extra_processing", "motion"], "systems": ["Excel"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": 5, "auto_rules": 5, "auto_digital": 3, "auto_volume": 5, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "decision", "name": "Is the order complete and clear?", "touch_minutes": 2, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": 0, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": [{"label": "Yes", "share": 80, "to": 5, "sort": 0}, {"label": "No: phone the customer and take it again", "share": 20, "to": 1, "sort": 1}]}, {"id": null, "lane": 2, "kind": "task", "name": "Bake and pack the order", "touch_minutes": 20, "wait_minutes": 0, "per_month": 120, "value": "adds", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "task", "name": "Write the delivery note", "touch_minutes": 4, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": 25, "wastes": ["extra_processing"], "systems": ["Paper delivery notes"], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "wait", "name": "Delivery notes go to the office once a week", "touch_minutes": 0, "wait_minutes": 7200, "per_month": 120, "value": "waste", "waste_share": null, "wastes": ["waiting", "inventory"], "systems": [], "personal_data": false, "pain": "Invoices go out up to a week late", "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Raise the invoice in QuickBooks", "touch_minutes": 8, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": 0, "wastes": [], "systems": ["QuickBooks"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": 5, "auto_rules": 5, "auto_digital": 5, "auto_volume": 5, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "end", "name": "Invoice emailed to the customer", "touch_minutes": 0, "wait_minutes": 0, "per_month": 120, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}]'::jsonb)$$, 'the bakery map saves');

create function pg_temp.step(n text) returns uuid language sql as $$
  select id from public.map_step where map_id = 'a7000000-0000-4000-8000-000000000001' and name = n $$;
grant execute on function pg_temp.step(text) to authenticated;

-- REQ-127: work type on each step.
select lives_ok($$update public.map_step set work_type = 'data_entry' where id in (pg_temp.step('Write the order on the paper pad'), pg_temp.step('Raise the invoice in QuickBooks'))$$,
  'REQ-127 a member with Delivery edit can set a work type');
select throws_ok($$update public.map_step set work_type = 'cooking' where id = pg_temp.step('Write the delivery note')$$, '23514', null, 'REQ-127 an unknown work type is refused');
select is((select work_type from public.map_step where id = pg_temp.step('Raise the invoice in QuickBooks')), 'data_entry', 'REQ-127 the work type is kept');

-- REQ-128: the catalogue, seeded for every tenant, edited by admins only.
select is((select count(*)::int from public.build_type), 8, 'REQ-128 eight build types seeded (seven builds and Fix first)');
select is((select string_agg(key, ',' order by sort) from public.build_type),
  'fix_first,integration,approval_workflow,document_reading,ai_drafting,knowledge_assistant,dashboard,entry_checks', 'REQ-128 in the catalogue order');
select is(pg_temp.affected($$update public.build_type set saving_share = 80 where key = 'integration'$$), 0, 'REQ-128 a member can''t change the catalogue');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$update public.build_type set saving_share = 85 where key = 'integration'$$), 1, 'REQ-128 an admin can change a saving share');
select throws_ok($$update public.build_type set saving_share = 0 where key = 'integration'$$, '23514', null, 'REQ-128 a saving share of 0% is refused');
select throws_ok($$update public.build_type set base_ingots = 2.3 where key = 'integration'$$, '23514', null, 'REQ-128 Ingots go in halves');
select throws_ok($$update public.build_type set active = false where key = 'fix_first'$$, 'P0001', null, 'REQ-132 Fix first can''t be switched off');
select throws_ok($$delete from public.build_type where key = 'fix_first'$$, 'P0001', null, 'REQ-132 Fix first can''t be removed');
select is(pg_temp.affected($$update public.framework_setting set rec_quick_win_months = 4$$), 1, 'REQ-131 an admin can change the payback limits');
select throws_ok($$update public.framework_setting set rec_quick_win_months = 13$$, '23514', null, 'REQ-131 the quick win limit can''t be above the bigger build limit');
reset role;
select pg_temp.staff('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.build_type), 8, 'REQ-144 the other tenant has its own catalogue and sees only that');

-- REQ-135: dismissals.
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.rec_dismissal (tenant_id, process_id, build_type, reason, signature, step_ids)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'integration', ' ', 'sig', '{}')$$, '23514', null, 'REQ-135 a dismissal needs a reason');
select lives_ok($$insert into public.rec_dismissal (tenant_id, process_id, build_type, reason, signature, step_ids)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'integration', 'Client is changing systems', 'sig',
          array[pg_temp.step('Write the order on the paper pad'), pg_temp.step('Raise the invoice in QuickBooks')])$$, 'REQ-135 a member can dismiss with a reason');
select lives_ok($$insert into public.rec_dismissal (tenant_id, process_id, build_type, reason, signature, step_ids)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'fix_first', 'Already agreed', 'sig',
          array[pg_temp.step('Write the delivery note')])$$, 'REQ-135 a second dismissal');
update public.map_step set pain = 'Still hard to read' where id = pg_temp.step('Write the order on the paper pad');
select is((select count(*)::int from public.rec_dismissal), 2, 'REQ-135 a note on a step leaves dismissals alone');
update public.map_step set touch_minutes = 7 where id = pg_temp.step('Raise the invoice in QuickBooks');
select is((select string_agg(build_type, ',') from public.rec_dismissal), 'fix_first', 'REQ-135 changing a step behind a dismissal clears it; others stay');

-- REQ-136: one opportunity per recommendation.
select is(public.add_recommendation_opportunity('a6000000-0000-4000-8000-000000000001', 'integration', 'Integration between systems: Order to invoice', 5287.68, 3, 3),
          public.add_recommendation_opportunity('a6000000-0000-4000-8000-000000000001', 'integration', 'Integration between systems: Order to invoice', 5287.68, 3, 3),
          'REQ-136 pressing it twice returns the same opportunity');
select is((select count(*)::int from public.ai_opportunity where rec_build_type = 'integration'), 1, 'REQ-136 and makes only one');
select is((select value_gbp_year from public.ai_opportunity where rec_build_type = 'integration'), 5287.68::numeric, 'REQ-136 with the saving as its value');
select is((select engagement_id from public.ai_opportunity where rec_build_type = 'integration'), 'a4000000-0000-4000-8000-000000000001'::uuid, 'REQ-136 on the process''s engagement');

-- REQ-137: draft the to be map.
create temp table drafted on commit drop as select public.draft_to_be_from_recommendation('a7000000-0000-4000-8000-000000000001',
  array[pg_temp.step('Write the order on the paper pad'), pg_temp.step('Raise the invoice in QuickBooks')], 90, 'Order to invoice: to be (Integration)') as id;
select is((select string_agg(s.touch_minutes::text, ',' order by s.sort) from public.map_step s where s.map_id = (select id from drafted)),
          '0,1,0,5,2,20,4,0,1,0', 'REQ-137 the to be copy has the matched steps cut by 90% (6 to 1, 7 to 1) and the rest unchanged');
select is((select kind || '/' || status from public.process_map where title = 'Order to invoice: to be (Integration)'), 'to_be/draft', 'REQ-137 it is a draft "to be" map');
select throws_ok($$select public.draft_to_be_from_recommendation((select id from public.process_map where title = 'Order to invoice: to be (Integration)'), '{}', 50, 'x')$$,
  'P0001', null, 'REQ-137 only an "as is" map can be drafted from');
select throws_ok($$select public.draft_to_be_from_recommendation('a7000000-0000-4000-8000-000000000001', array[gen_random_uuid()], 50, 'x')$$, 'P0001', null, 'REQ-137 a step from another map is refused');

-- REQ-141, REQ-142: Rivet's drafts are kept unedited.
select lives_ok($$insert into public.rec_summary_draft (id, tenant_id, organisation_id, model, sent, body) values
  ('a8000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'claude-opus-5-5', '{"company": "Bakery Example Ltd"}', 'We looked at the maps.')$$,
  'REQ-142 a Rivet draft is recorded');
select throws_ok($$update public.rec_summary_draft set body = 'changed'$$, '42501', null, 'REQ-142 Rivet''s draft can''t be edited');
select throws_ok($$insert into public.rec_snapshot (tenant_id, organisation_id, content, signature, summary_draft_id) values
  ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', '{"recommendations": []}', 'sig', 'a8000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'REQ-141 a Rivet summary isn''t published without the confirmed text');

-- REQ-138: publish a snapshot; it is permanent; the client sees only their own latest.
select lives_ok($$insert into public.rec_snapshot (tenant_id, organisation_id, content, signature, summary) values
  ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', '{"company": "Bakery Example Ltd", "recommendations": [{"title": "Integration"}]}', 'sig', 'Checked text'),
  ('a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000002', '{"company": "Freight Example Ltd", "recommendations": []}', 'sig', null)$$,
  'REQ-138 a member can publish a snapshot');
select throws_ok($$update public.rec_snapshot set summary = 'changed'$$, '42501', null, 'REQ-138 a published snapshot can''t be changed');
select throws_ok($$delete from public.rec_snapshot$$, '42501', null, 'REQ-138 or deleted');
reset role;
select pg_temp.client();
select is(public.portal_recommendations() -> 'content' ->> 'company', 'Bakery Example Ltd', 'REQ-138 the client sees their own published list');
select is((select count(*)::int from public.rec_snapshot), 0, 'REQ-144 a client can''t read the snapshot table');
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is(pg_temp.affected($$delete from public.rec_dismissal$$), 0, 'REQ-144 a viewer can''t remove a dismissal');
reset role;
select ok((select count(*) from public.audit_event where entity_type in ('rec_dismissal', 'rec_snapshot', 'build_type')) >= 4, 'REQ-144 changes are in the audit trail');

select * from finish();
rollback;
