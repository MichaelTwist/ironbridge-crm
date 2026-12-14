-- Purchasing tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(20);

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
insert into public.engagement (id, tenant_id, title, organisation_id) values
  ('a4000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A job', 'a2000000-0000-4000-8000-000000000001'),
  ('b4000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B job', 'b2000000-0000-4000-8000-000000000001');

-- 1. A member raises a purchase order: numbered at once, lines fixed once it is sent.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.sales_document (id, tenant_id, kind, organisation_id, title, issue_date)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'purchase_order',
    'a2000000-0000-4000-8000-000000000001', 'Laptops', '2026-12-01');
select is((select ref from public.sales_document where id = 'a5000000-0000-4000-8000-000000000001'),
  'PO-2026-001', 'a purchase order is numbered PO-YYYY-NNN');
insert into public.sales_line (tenant_id, document_id, description, quantity, unit_price, vat_code, category_id)
  select 'a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'Laptop', 2, 800, 'standard', id
  from public.expense_category where name = 'Small IT equipment';
select is((select total from public.sales_document_total where document_id = 'a5000000-0000-4000-8000-000000000001'),
  1920.00::numeric, 'purchase order totals include VAT');
select lives_ok($$update public.sales_document set status = 'sent' where id = 'a5000000-0000-4000-8000-000000000001'$$,
  'a member can mark a purchase order sent');
select throws_ok($$insert into public.sales_line (tenant_id, document_id, description, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'Mouse', 20)$$,
  'P0001', null, 'a sent purchase order''s lines are fixed');
select throws_ok($$update public.sales_document set status = 'approved' where id = 'a5000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a purchase order has its own statuses');
select throws_ok($$insert into public.sales_line (tenant_id, document_id, description, unit_price, is_credits)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'Pack', 100, true)$$,
  'P0001', null, 'no edits to a sent purchase order');

-- 2. A member enters a supplier bill from it; it is numbered and due 30 days after its date.
insert into public.sales_document (id, tenant_id, kind, organisation_id, source_id, customer_reference, issue_date)
  values ('a5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'bill',
    'a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'SUP-7781', '2026-12-05');
select is((select ref || ' ' || due_date from public.sales_document where id = 'a5000000-0000-4000-8000-000000000002'),
  'BILL-2026-001 2027-01-04', 'a bill is numbered BILL-YYYY-NNN and due in 30 days');
select throws_ok($$insert into public.sales_line (tenant_id, document_id, description, unit_price, is_credits)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000002', 'Pack', 100, true)$$,
  '23514', null, 'a bill cannot carry a credit pack');
insert into public.sales_line (id, tenant_id, document_id, description, quantity, unit_price, vat_code)
  values ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000',
    'a5000000-0000-4000-8000-000000000002', 'Laptop', 2, 800, 'standard');
select throws_ok($$update public.sales_document set status = 'approved' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'a member cannot approve a bill');
select throws_ok($$insert into public.sales_document (tenant_id, kind, status, organisation_id)
  values ('a0000000-0000-4000-8000-000000000000', 'bill', 'approved', 'a2000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'a bill starts as a draft');

-- 3. An admin approves it once every line has a category; then it is locked until paid.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$update public.sales_document set status = 'approved' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '23514', 'every line of a bill needs a category', 'approval needs a category on every line');
update public.sales_line set category_id = (select id from public.expense_category where name = 'Small IT equipment')
  where id = 'a6000000-0000-4000-8000-000000000001';
select lives_ok($$update public.sales_document set status = 'approved' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  'an admin approves the bill');
select throws_ok($$update public.sales_document set customer_reference = 'X' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'an approved bill is locked');
select throws_ok($$delete from public.sales_line where document_id = 'a5000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'an approved bill''s lines are locked');
select lives_ok($$update public.sales_document set status = 'paid', paid_on = '2026-12-20' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  'an admin marks the bill paid');
select is((select count(*)::int from public.credit_ledger where invoice_id = 'a5000000-0000-4000-8000-000000000002'), 0,
  'paying a bill adds no client credits');
select lives_ok($$insert into public.books_sync (tenant_id, batch_id, system, method, record_type, record_id)
  values ('a0000000-0000-4000-8000-000000000000', gen_random_uuid(), 'quickbooks', 'file', 'bill',
    'a5000000-0000-4000-8000-000000000002')$$, 'a bill can be recorded as sent to QuickBooks');

-- 4. Purchasing belongs to Books: someone with CRM access only can't see it.
insert into public.module_access (tenant_id, user_id, module, level) values
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'books', 'none');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.sales_document) + (select count(*)::int from public.sales_line), 0,
  'without Books access, purchase orders, bills and their lines are hidden');

-- 5. Another tenant sees none of it.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.sales_document) + (select count(*)::int from public.sales_line), 0,
  'another tenant sees none of A''s purchasing');
select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id)
  values ('b0000000-0000-4000-8000-000000000000', 'bill', 'a2000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'a bill cannot name another tenant''s supplier');

select * from finish();
rollback;
