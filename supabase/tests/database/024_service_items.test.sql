-- Service codes (price list) tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(10);

-- Fixtures: tenant A (admin, member, viewer) and tenant B (admin).
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.viewer@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}');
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
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Supplies Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ann', 'Able');
delete from app.enquiry_inbox;
insert into app.enquiry_inbox (tenant_id) values ('a0000000-0000-4000-8000-000000000000');

create function pg_temp.sign_in(uid uuid, tenant uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal,
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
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
reset role;

-- 1. An admin adds service codes; a member and a viewer can read them but not change them.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
insert into public.service_item (id, tenant_id, code, name, unit, unit_price) values
  ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'DR', 'Consultancy day rate', 'day', 750),
  ('a6000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'FORGE', 'Framework delivery', 'fixed price', 5000);
select is((select count(*)::int from public.service_item), 2, 'an admin adds service codes');
select throws_ok($$insert into public.service_item (tenant_id, code, name, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'DR', 'Duplicate', 1)$$,
  '23505', null, 'a code is used once per tenant');
select throws_ok($$insert into public.service_item (tenant_id, code, name, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'day rate', 'Bad code', 1)$$,
  '23514', null, 'codes are capitals, digits and dashes');
select throws_ok($$insert into public.service_item (tenant_id, code, name, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'NEG', 'Negative', -1)$$,
  '23514', null, 'a price is not negative');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.service_item), 2, 'a member reads the price list');
select is(pg_temp.affected($$update public.service_item set unit_price = 1$$), 0,
  'a member cannot change prices');
select throws_ok($$insert into public.service_item (tenant_id, code, name, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'X', 'Member code', 1)$$,
  '42501', null, 'a member cannot add a code');

-- 2. A member's quote line remembers the code it was filled from.
insert into public.sales_document (id, tenant_id, kind, organisation_id)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'quote',
    'a2000000-0000-4000-8000-000000000001');
insert into public.sales_line (tenant_id, document_id, description, quantity, unit_price, service_item_id)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001',
    'Consultancy day rate', 3, 750, 'a6000000-0000-4000-8000-000000000001');
select is((select service_item_id from public.sales_line where document_id = 'a5000000-0000-4000-8000-000000000001'),
  'a6000000-0000-4000-8000-000000000001'::uuid, 'a line keeps its service code');

-- 3. Another tenant sees none of A's codes and cannot use them.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.service_item), 0, 'another tenant sees none of A''s codes');
insert into public.sales_document (id, tenant_id, kind, organisation_id)
  values ('b5000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'quote',
    'b2000000-0000-4000-8000-000000000001');
select throws_ok($$insert into public.sales_line (tenant_id, document_id, description, quantity, unit_price, service_item_id)
  values ('b0000000-0000-4000-8000-000000000000', 'b5000000-0000-4000-8000-000000000001', 'x', 1, 1,
    'a6000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'a line cannot use another tenant''s code');

select * from finish();
rollback;
