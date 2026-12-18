-- Living process maps tests (run with: supabase test db). Rolled back at the end. Fictional data only.
-- Figures are checked against the independent answer key from the build-from-spec trial (CRM-REP-002).
begin;
select plan(45);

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
select lives_ok($$select public.save_map_steps('a7000000-0000-4000-8000-000000000002', '[{"name": "Customer", "kind": "role", "hourly_cost": 0}, {"name": "Sales coordinator", "kind": "role", "hourly_cost": 20}, {"name": "Transport planner", "kind": "role", "hourly_cost": 24}]'::jsonb, '[{"id": null, "lane": 0, "kind": "start", "name": "Quote request arrives by email", "touch_minutes": 0, "wait_minutes": 0, "per_month": 60, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Re-key the request into the job spreadsheet", "touch_minutes": 10, "wait_minutes": 0, "per_month": 60, "value": "waste", "waste_share": null, "wastes": ["extra_processing"], "systems": ["Outlook", "Excel"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": 5, "auto_rules": 5, "auto_digital": 5, "auto_volume": 4, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "task", "name": "Plan the route and price it", "touch_minutes": 35, "wait_minutes": 480, "per_month": 60, "value": "adds", "waste_share": null, "wastes": [], "systems": ["Route spreadsheet"], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": 3, "auto_rules": 2, "auto_digital": 4, "auto_volume": 4, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Write the quote in Word", "touch_minutes": 15, "wait_minutes": 0, "per_month": 60, "value": "needed", "waste_share": 30, "wastes": ["extra_processing"], "systems": ["Word"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": 4, "auto_rules": 4, "auto_digital": 4, "auto_volume": 4, "measured": false, "branches": []}, {"id": null, "lane": 0, "kind": "wait", "name": "Customer decides", "touch_minutes": 0, "wait_minutes": 4320, "per_month": 60, "value": "needed", "waste_share": 0, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "task", "name": "Book the job on the planning board", "touch_minutes": 10, "wait_minutes": 0, "per_month": 36, "value": "needed", "waste_share": 50, "wastes": ["motion"], "systems": ["Whiteboard"], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "end", "name": "Job booked", "touch_minutes": 0, "wait_minutes": 0, "per_month": 36, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}]'::jsonb)$$, 'the freight "as is" map saves');
select lives_ok($$select public.save_map_steps('a7000000-0000-4000-8000-000000000003', '[{"name": "Customer", "kind": "role", "hourly_cost": 0}, {"name": "Sales coordinator", "kind": "role", "hourly_cost": 20}, {"name": "Transport planner", "kind": "role", "hourly_cost": 24}]'::jsonb, '[{"id": null, "lane": 0, "kind": "start", "name": "Quote request arrives by email", "touch_minutes": 0, "wait_minutes": 0, "per_month": 60, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Check the request the web form put in the spreadsheet", "touch_minutes": 2, "wait_minutes": 0, "per_month": 60, "value": "needed", "waste_share": 0, "wastes": [], "systems": ["Web form", "Excel"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": true, "branches": []}, {"id": null, "lane": 2, "kind": "task", "name": "Plan the route and price it", "touch_minutes": 20, "wait_minutes": 60, "per_month": 60, "value": "adds", "waste_share": null, "wastes": [], "systems": ["Route spreadsheet"], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": 3, "auto_rules": 2, "auto_digital": 4, "auto_volume": 4, "measured": true, "branches": []}, {"id": null, "lane": 1, "kind": "task", "name": "Send the quote from the template", "touch_minutes": 4, "wait_minutes": 0, "per_month": 60, "value": "needed", "waste_share": 0, "wastes": [], "systems": ["Quote template"], "personal_data": true, "pain": null, "hourly_cost": null, "auto_repetitive": 4, "auto_rules": 4, "auto_digital": 4, "auto_volume": 4, "measured": true, "branches": []}, {"id": null, "lane": 0, "kind": "wait", "name": "Customer decides", "touch_minutes": 0, "wait_minutes": 4320, "per_month": 60, "value": "needed", "waste_share": 0, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "task", "name": "Book the job on the planning board", "touch_minutes": 10, "wait_minutes": 0, "per_month": 36, "value": "needed", "waste_share": 50, "wastes": ["motion"], "systems": ["Whiteboard"], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}, {"id": null, "lane": 2, "kind": "end", "name": "Job booked", "touch_minutes": 0, "wait_minutes": 0, "per_month": 36, "value": "needed", "waste_share": null, "wastes": [], "systems": [], "personal_data": false, "pain": null, "hourly_cost": null, "auto_repetitive": null, "auto_rules": null, "auto_digital": null, "auto_volume": null, "measured": false, "branches": []}]'::jsonb)$$, 'the freight "to be" map saves');

-- 2. The rules on maps, lanes, steps and branches.
select throws_ok($$insert into public.process_map (tenant_id, process_id, kind, title)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'as_is', 'Second as is')$$, '23505', null, 'only one "as is" map per process');
select lives_ok($$insert into public.process_map (tenant_id, process_id, kind, title)
  values ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'to_be', 'Idea 1'), ('a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', 'to_be', 'Idea 2')$$,
  'any number of "to be" maps');
select throws_ok($$update public.process_map set status = 'approved' where id = 'a7000000-0000-4000-8000-000000000001'$$, '23514', null, 'status is draft, checked or published');
select throws_ok($$update public.map_lane set hourly_cost = -1 where map_id = 'a7000000-0000-4000-8000-000000000001'$$, '23514', null, 'no negative lane cost');
select throws_ok($$update public.map_step set touch_minutes = -1 where map_id = 'a7000000-0000-4000-8000-000000000001' and sort = 1$$, '23514', null, 'no negative minutes');
select throws_ok($$update public.map_step set wastes = array['delay'] where map_id = 'a7000000-0000-4000-8000-000000000001' and sort = 1$$, '23514', null, 'waste tags are the eight wastes');
select throws_ok($$update public.map_step set waste_share = 50 where map_id = 'a7000000-0000-4000-8000-000000000001' and value = 'adds'$$, '23514', null, 'a waste share only on a "needed" step');
select throws_ok($$update public.map_step set kind = 'subprocess' where map_id = 'a7000000-0000-4000-8000-000000000001' and sort = 1$$, '23514', null, 'five step kinds only');
set constraints all immediate;
select throws_ok($$update public.map_branch set share = 30 where map_id = 'a7000000-0000-4000-8000-000000000001' and share = 20$$, 'P0001', null, 'a decision''s branches must add up to 100%');
set constraints all deferred;
select throws_ok($$update public.map_step set lane_id = (select id from public.map_lane where map_id = 'a7000000-0000-4000-8000-000000000002' limit 1)
  where map_id = 'a7000000-0000-4000-8000-000000000001' and sort = 1$$, '23503', null, 'a step can''t sit in another map''s lane');

-- 3. The sums, to the penny and the minute (answer key).
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'hours_per_month'), '95.20', 'bakery: 95.20 hours a month');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'cost_per_year_pence'), '1872000', 'bakery: £18,720.00 a year');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'waste_per_year_pence'), '456000', 'bakery: waste £4,560.00 a year');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'waste_percent'), '24', 'bakery: waste 24%');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'rework_per_year_pence'), '100800', 'bakery: the 20% rework loop costs £1,008.00 a year');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'lead_time_minutes'), '7485', 'bakery: lead time 7,485 minutes');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'cycle_efficiency_percent'), '0.3', 'bakery: cycle efficiency 0.3%');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000001', 'handoffs'), '3', 'bakery: 3 handoffs');
select is(pg_temp.fig('a7000000-0000-4000-8000-000000000003', 'cost_per_year_pence'), '892800', 'freight "to be": £8,928.00 a year');

-- 4. Publishing fills the register; a "to be" map adds its saving.
select is((select hours_per_month::text from public.client_process where id = 'a6000000-0000-4000-8000-000000000001'), null, 'a draft map leaves the register alone');
update public.process_map set status = 'published' where id in ('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000002');
select is((select hours_per_month || ' ' || cost_per_hour_gbp || ' ' || waste_percent || ' ' || map_waste_gbp_year from public.client_process
  where id = 'a6000000-0000-4000-8000-000000000001'), '95.2 16.39 24 4560.00', 'bakery register: 95.2 h, £16.39 an hour, 24%, waste £4,560.00');
select is((select cost_per_hour_gbp::text from public.client_process where id = 'a6000000-0000-4000-8000-000000000002'), '22.48', 'freight register: £22.48 an hour');
select is((select map_saving_gbp_year::text from public.client_process where id = 'a6000000-0000-4000-8000-000000000002'), null, 'no saving until a "to be" map is published');
update public.process_map set status = 'published', published_on = '2027-01-20' where id = 'a7000000-0000-4000-8000-000000000003';
select is((select map_saving_gbp_year || ' ' || map_saving_hours_month from public.client_process where id = 'a6000000-0000-4000-8000-000000000002'),
  '8880.00 34.00', 'freight saving: £8,880.00 a year, 34 hours a month');
select is((select cost_per_hour_gbp::text from public.client_process where id = 'a6000000-0000-4000-8000-000000000002'), '22.48', 'the "to be" map doesn''t change the register''s figures');

-- 5. Copy and "Add to AI opportunities".
select ok(public.copy_process_map('a7000000-0000-4000-8000-000000000001', '') is not null, 'a member makes a "to be" copy');
select is((select title || ' ' || (select count(*) from public.map_step s where s.map_id = m.id and s.copied_from_step is not null)
  from public.process_map m where m.copied_from = 'a7000000-0000-4000-8000-000000000001'), 'Order to invoice: to be 10',
  'a copy is called "… to be" and every step remembers where it came from');
select ok(public.add_step_opportunity((select id from public.map_step where map_id = 'a7000000-0000-4000-8000-000000000001' and name = 'Raise the invoice in QuickBooks')) is not null,
  'a member adds a step to the AI opportunities');
select is((select value_gbp_year || ' ' || effort || ' ' || risk from public.ai_opportunity
  where map_step_id = ((select id from public.map_step where map_id = 'a7000000-0000-4000-8000-000000000001' and name = 'Raise the invoice in QuickBooks'))),
  '3456.00 3 3', 'an opportunity from a step is valued at the step''s own cost a year');

-- 6. Viewers, module access and other tenants.
reset role;
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select ok((select count(*) from public.map_step) > 0, 'a viewer reads the maps');
select is(pg_temp.affected($$update public.map_step set name = 'x'$$), 0, 'a viewer changes nothing');
reset role;
insert into public.module_access (tenant_id, user_id, module, level) values ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'delivery', 'none');
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.process_map), 0, 'Delivery "none" hides the maps');
reset role;
select pg_temp.staff('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.process_map) + (select count(*)::int from public.map_step), 0, 'another tenant sees no maps');
select throws_ok($$insert into public.map_lane (tenant_id, map_id, name, sort) values ('b0000000-0000-4000-8000-000000000000', 'a7000000-0000-4000-8000-000000000001', 'x', 9)$$,
  '23503', null, 'another tenant can''t attach a lane to this tenant''s map');

-- 7. The portal: own published maps only, comments and sign-off are permanent, the gate item is ticked.
reset role;
select pg_temp.client();
select is((select jsonb_array_length(public.portal_maps())), 1, 'the client sees their one published map');
select is((select count(*)::int from public.process_map), 0, 'the client can''t read the map tables directly');
select lives_ok($$select public.portal_map_comment('a7000000-0000-4000-8000-000000000001',
  (select (s ->> 'id')::uuid from jsonb_array_elements(public.portal_maps() -> 0 -> 'steps') s where s ->> 'name' like 'Delivery notes%'),
  'We could photograph the notes on the van.')$$, 'the client comments on a step');
select throws_ok($$select public.portal_map_comment('a7000000-0000-4000-8000-000000000002', null, 'Not mine')$$, '42501', null,
  'the client can''t comment on another company''s map');
select lives_ok($$select public.portal_map_signoff('a7000000-0000-4000-8000-000000000001')$$, 'the client signs off "This is how it works today"');
reset role;
select is((select count(*)::int from public.engagement_gate_check where engagement_id = 'a4000000-0000-4000-8000-000000000001'
  and body ilike 'Client agrees the descriptions%' and note like 'Ticked by the client''s sign-off%'), 1, 'the sign-off ticks the Find gate item');
select pg_temp.staff('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$delete from public.map_comment$$, '42501', null, 'nobody deletes a client comment, not even an admin');
select throws_ok($$update public.map_signoff set by_email = 'x@example.com'$$, '42501', null, 'nobody changes a sign-off');

select * from finish();
rollback;
