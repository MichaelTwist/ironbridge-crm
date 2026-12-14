-- Books tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(31);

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
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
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

-- 1. Every tenant starts with book settings (VAT off) and expense categories.
select is((select vat_registered from public.books_setting where tenant_id = 'a0000000-0000-4000-8000-000000000000'), false,
  'books start with VAT registration off');
select ok((select count(*) from public.expense_category where tenant_id = 'b0000000-0000-4000-8000-000000000000') >= 10,
  'a tenant starts with expense categories');

-- 2. A member drafts a quote; it is numbered at once and given a valid-until date.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.sales_document (id, tenant_id, kind, organisation_id, engagement_id, title, issue_date)
  values ('a5000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'quote',
    'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'Discovery', '2026-12-01');
select is((select ref || ' ' || valid_until from public.sales_document where id = 'a5000000-0000-4000-8000-000000000001'),
  'QUO-2026-001 2026-12-31', 'a quote is numbered QUO-YYYY-NNN and valid for 30 days');
insert into public.sales_line (tenant_id, document_id, description, quantity, unit_price, vat_code)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000001', 'Process mapping', 2.5, 99.99, 'standard');
select is((select net || ' ' || vat from public.sales_line where document_id = 'a5000000-0000-4000-8000-000000000001'),
  '249.98 50.00', 'line net and VAT are worked out to the penny');

-- 3. A member drafts an invoice with a credit pack, but cannot issue it.
insert into public.sales_document (id, tenant_id, kind, organisation_id, engagement_id, source_id, title)
  values ('a5000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'invoice',
    'a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001',
    'a5000000-0000-4000-8000-000000000001', 'Ingot pack');
select is((select ref from public.sales_document where id = 'a5000000-0000-4000-8000-000000000002'), null,
  'a draft invoice has no number yet');
insert into public.sales_line (tenant_id, document_id, description, quantity, unit_price, is_credits)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000002', '20 Ingots', 20, 100, true);
select throws_ok($$update public.sales_document set status = 'issued' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'a member cannot issue an invoice');
select throws_ok($$insert into public.sales_document (tenant_id, kind, status, organisation_id, title)
  values ('a0000000-0000-4000-8000-000000000000', 'invoice', 'paid', 'a2000000-0000-4000-8000-000000000001', 'Sneaky')$$,
  '23514', null, 'an invoice cannot be created already issued or paid');

-- 3b. Sales orders: numbered SO-YYYY-NNN, locked once confirmed, and an invoice can come from one.
insert into public.sales_document (id, tenant_id, kind, organisation_id, source_id, title, issue_date)
  values ('a5000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'order',
    'a2000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'Order', '2026-12-02');
select is((select ref || ' ' || coalesce(valid_until::text, '-') from public.sales_document where id = 'a5000000-0000-4000-8000-000000000004'),
  'SO-2026-001 -', 'an order is numbered SO-YYYY-NNN and has no valid-until date');
insert into public.sales_line (tenant_id, document_id, description, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000004', 'Order stage', 500);
update public.sales_document set status = 'confirmed' where id = 'a5000000-0000-4000-8000-000000000004';
select throws_ok($$update public.sales_line set unit_price = 1 where document_id = 'a5000000-0000-4000-8000-000000000004'$$,
  'P0001', null, 'a confirmed order''s lines cannot be changed');
select throws_ok($$delete from public.sales_document where id = 'a5000000-0000-4000-8000-000000000004'$$,
  'P0001', null, 'a confirmed order cannot be deleted');
select throws_ok($$update public.sales_document set status = 'issued' where id = 'a5000000-0000-4000-8000-000000000004'$$,
  '23514', null, 'an order cannot take an invoice status');
select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, source_id, title)
  values ('a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001',
    'a5000000-0000-4000-8000-000000000004', 'Backwards')$$,
  '23514', null, 'a quote is not made from another document');

-- 4. A viewer cannot draft anything.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, title)
  values ('a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001', 'No')$$,
  '42501', null, 'a viewer cannot draft a quote');
select is((select count(*)::int from public.sales_document), 3, 'a viewer can read quotes, orders and invoices');

-- 5. An admin issues it: numbered, dated, then locked.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
insert into public.sales_document (id, tenant_id, kind, organisation_id, title)
  values ('a5000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'invoice',
    'a2000000-0000-4000-8000-000000000001', 'Empty');
select throws_ok($$update public.sales_document set status = 'issued' where id = 'a5000000-0000-4000-8000-000000000003'$$,
  '23514', null, 'an invoice with no lines cannot be issued');
update public.sales_document set status = 'issued', issue_date = '2026-12-05'
  where id = 'a5000000-0000-4000-8000-000000000002';
select is((select ref || ' ' || due_date from public.sales_document where id = 'a5000000-0000-4000-8000-000000000002'),
  'INV-2026-001 2027-01-04', 'issuing gives the number and a due date 30 days on');
select throws_ok($$update public.sales_document set title = 'Changed' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'an issued invoice cannot be edited');
select throws_ok($$update public.sales_line set unit_price = 1 where document_id = 'a5000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'an issued invoice''s lines cannot be edited');
select throws_ok($$insert into public.sales_line (tenant_id, document_id, description, unit_price)
  values ('a0000000-0000-4000-8000-000000000000', 'a5000000-0000-4000-8000-000000000002', 'Extra', 5)$$,
  'P0001', null, 'no lines can be added to an issued invoice');
select throws_ok($$delete from public.sales_document where id = 'a5000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'an issued invoice cannot be deleted');
select throws_ok($$update public.sales_document set status = 'draft' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '23514', null, 'an issued invoice cannot go back to draft');

-- 6. Marking it paid adds the credit pack to the client's balance, once.
select throws_ok($$update public.sales_document set status = 'paid' where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '23514', null, 'paid needs a payment date');
update public.sales_document set status = 'paid', paid_on = '2026-12-10' where id = 'a5000000-0000-4000-8000-000000000002';
select is((select credits || ' ' || amount_gbp || ' ' || occurred_on || ' ' || expires_on from public.credit_ledger
  where invoice_id = 'a5000000-0000-4000-8000-000000000002'), '20.0 2000.00 2026-12-10 2027-12-10',
  'a paid credit pack goes onto the credit balance with a 12-month expiry');
select throws_ok($$update public.sales_document set status = 'void', void_reason = 'x', paid_on = null
  where id = 'a5000000-0000-4000-8000-000000000002'$$,
  '23514', null, 'a paid invoice cannot then be voided');
select is((select total::text from public.sales_document_total where document_id = 'a5000000-0000-4000-8000-000000000002'),
  '2000.00', 'totals come from the lines');

-- 7. Expenses: a member records one; recharges need an engagement.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.expense (tenant_id, spent_on, supplier, description, category_id, net, vat)
  select 'a0000000-0000-4000-8000-000000000000', '2026-12-03', 'Example Software Ltd', 'Monthly plan', id, 20, 4
  from public.expense_category where name = 'Software and subscriptions'$$, 'a member can record an expense');
select throws_ok($$insert into public.expense (tenant_id, spent_on, supplier, description, category_id, net, rechargeable)
  select 'a0000000-0000-4000-8000-000000000000', '2026-12-03', 'Example Rail', 'Train', id, 50, true
  from public.expense_category where name = 'Travel'$$,
  '23514', null, 'a rechargeable expense needs an engagement');

-- 8. Only an admin records what went to the accounting system, and it can't be changed.
select throws_ok($$insert into public.books_sync (tenant_id, batch_id, system, method, record_type, record_id)
  values ('a0000000-0000-4000-8000-000000000000', gen_random_uuid(), 'xero', 'file', 'invoice',
    'a5000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'a member cannot record an export');

-- 9. A reference (title) is optional: the number identifies the document.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.sales_document (tenant_id, kind, organisation_id, issue_date)
  values ('a0000000-0000-4000-8000-000000000000', 'quote', 'a2000000-0000-4000-8000-000000000001', '2027-01-05')$$,
  'a quote needs no title');
select is((select ref from public.sales_document where issue_date = '2027-01-05' and title is null),
  'QUO-2027-001', 'an untitled quote is still numbered');

-- 10. Another tenant sees none of it.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.sales_document) + (select count(*)::int from public.sales_line)
  + (select count(*)::int from public.expense) + (select count(*)::int from public.sales_document_total), 0,
  'another tenant sees none of A''s books');

select * from finish();
rollback;
