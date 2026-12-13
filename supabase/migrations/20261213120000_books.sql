-- Books: quotes, sales orders, invoices and expenses, and a record of what has gone to the accounting system.
--
-- The accounting system (Xero or QuickBooks, not yet chosen) stays the company's real books. The
-- CRM is where work is quoted, invoiced and costed; issued invoices and expenses are sent across
-- (an import file to begin with, a live connection later) and books_sync remembers what went, so
-- nothing is sent twice.
--
-- Rules the database enforces (decided 13 Dec 2026, see CRM-DEC-002):
--   * Anyone who can write drafts quotes, invoices and expenses.
--   * Only an admin issues an invoice, marks it paid or voids it. The invoice number is given at
--     issue (INV-YYYY-NNN, no gaps from deleted drafts). After issue the invoice can't be edited
--     or deleted: a mistake is voided (with a reason) and a new invoice raised.
--   * A paid invoice with credit lines adds those credits to the client's balance (credit_ledger).
--   * VAT is worked out per line from a VAT code; amounts are pounds to the penny.

-- Company details printed on quotes and invoices, and accounting choices. One row per tenant.
create table public.books_setting (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  legal_name text not null default 'IronBridge Applied Solutions Limited'
    check (char_length(legal_name) between 1 and 120),
  address text check (char_length(address) <= 400),
  company_number text check (company_number ~ '^[A-Z0-9]{8}$'),
  email text check (char_length(email) <= 254),
  vat_registered boolean not null default false,
  vat_number text check (vat_number ~ '^GB[0-9]{9}([0-9]{3})?$'),
  payment_terms_days integer not null default 30 check (payment_terms_days between 0 and 120),
  quote_valid_days integer not null default 30 check (quote_valid_days between 1 and 365),
  bank_name text check (char_length(bank_name) <= 80),
  bank_account_name text check (char_length(bank_account_name) <= 120),
  bank_sort_code text check (bank_sort_code ~ '^[0-9]{2}-[0-9]{2}-[0-9]{2}$'),
  bank_account_number text check (bank_account_number ~ '^[0-9]{8}$'),
  invoice_note text check (char_length(invoice_note) <= 600),
  accounting_system text not null default 'quickbooks' check (accounting_system in ('none', 'xero', 'quickbooks')),
  sales_account_code text not null default 'Consultancy services' check (char_length(sales_account_code) between 1 and 100),
  credits_account_code text not null default 'Ingot packs' check (char_length(credits_account_code) between 1 and 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id),
  check (not vat_registered or vat_number is not null)
);
comment on table public.books_setting is 'Company details for quotes and invoices, VAT status and accounting codes.';
comment on column public.books_setting.sales_account_code is
  'Where invoiced work goes: a QuickBooks product or service name, or a Xero account code.';
comment on column public.books_setting.credits_account_code is
  'Where prepaid credit packs go: a QuickBooks product or service (posting to deferred income), or a Xero account code.';
select app.apply_spine_rules('public.books_setting', 'admin');

-- Expense categories, each with the accounting system's account code. Admins edit them.
create table public.expense_category (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null check (char_length(name) between 1 and 60),
  account_code text not null check (char_length(account_code) between 1 and 100),
  pl_group text not null default 'other' check (pl_group in
    ('direct', 'staff', 'premises', 'travel', 'it', 'marketing', 'professional', 'office', 'finance', 'other')),
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, name)
);
comment on table public.expense_category is 'Expense categories mapped to the accounting system''s account (QuickBooks account name or Xero code).';
select app.apply_spine_rules('public.expense_category', 'admin');

-- Quotes, sales orders and invoices share one shape. Quotes and orders are numbered when created;
-- an invoice when issued. source_id links an order or invoice to the document it was made from.
create table public.sales_document (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  kind text not null check (kind in ('quote', 'order', 'invoice')),
  ref text,
  status text not null default 'draft',
  organisation_id uuid not null,
  contact_id uuid,
  engagement_id uuid,
  source_id uuid,
  title text not null check (char_length(title) between 1 and 120),
  issue_date date,
  due_date date,
  valid_until date,
  customer_reference text check (char_length(customer_reference) <= 60),
  notes text check (char_length(notes) <= 2000),
  paid_on date,
  void_reason text check (char_length(void_reason) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, ref),
  check ((kind = 'quote' and status in ('draft', 'sent', 'accepted', 'declined'))
      or (kind = 'order' and status in ('draft', 'confirmed', 'completed', 'cancelled'))
      or (kind = 'invoice' and status in ('draft', 'issued', 'paid', 'void'))),
  check ((kind = 'quote' and ref ~ '^QUO-[0-9]{4}-[0-9]{3}$')
      or (kind = 'order' and ref ~ '^SO-[0-9]{4}-[0-9]{3}$')
      or (kind = 'invoice' and status = 'draft' and ref is null)
      or (kind = 'invoice' and status <> 'draft' and ref ~ '^INV-[0-9]{4}-[0-9]{3}$')),
  check (kind = 'invoice' or (paid_on is null and void_reason is null)),
  check (kind <> 'quote' or source_id is null),
  check (kind = 'quote' or valid_until is null),
  check (status <> 'paid' or paid_on is not null),
  check (status <> 'void' or char_length(void_reason) > 0),
  check (due_date is null or issue_date is null or due_date >= issue_date),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete set null (contact_id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete set null (engagement_id),
  foreign key (tenant_id, source_id) references public.sales_document (tenant_id, id) on delete set null (source_id)
);
create index sales_document_org_idx on public.sales_document (tenant_id, organisation_id);
create index sales_document_kind_idx on public.sales_document (tenant_id, kind, status, issue_date);
create index sales_document_source_idx on public.sales_document (tenant_id, source_id);
create index sales_document_engagement_idx on public.sales_document (tenant_id, engagement_id);
comment on table public.sales_document is 'Quotes (QUO-YYYY-NNN), sales orders (SO-YYYY-NNN) and invoices (INV-YYYY-NNN, numbered at issue).';
select app.apply_spine_rules('public.sales_document', 'standard');

create table public.sales_line (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  document_id uuid not null,
  position integer not null default 0 check (position between 0 and 999),
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 100000),
  unit_price numeric(12, 2) not null check (unit_price between -1000000 and 1000000),
  vat_code text not null default 'none' check (vat_code in ('standard', 'reduced', 'zero', 'exempt', 'none')),
  is_credits boolean not null default false,
  net numeric(14, 2) generated always as (round(quantity * unit_price, 2)) stored,
  vat numeric(14, 2) generated always as (round(round(quantity * unit_price, 2) *
    case vat_code when 'standard' then 0.20 when 'reduced' then 0.05 else 0 end, 2)) stored,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check (not is_credits or unit_price > 0),
  foreign key (tenant_id, document_id) references public.sales_document (tenant_id, id) on delete cascade
);
create index sales_line_document_idx on public.sales_line (tenant_id, document_id, position);
comment on column public.sales_line.is_credits is
  'A prepaid credit pack: the quantity is the number of credits added when the invoice is paid.';
select app.apply_spine_rules('public.sales_line', 'standard');

-- Totals per quote or invoice, worked out from the lines (so they can never disagree).
create view public.sales_document_total with (security_invoker = true) as
  select d.id as document_id, d.tenant_id,
    coalesce(sum(l.net), 0)::numeric(14, 2) as net,
    coalesce(sum(l.vat), 0)::numeric(14, 2) as vat,
    coalesce(sum(l.net + l.vat), 0)::numeric(14, 2) as total,
    coalesce(sum(l.quantity) filter (where l.is_credits), 0)::numeric(12, 2) as credits
  from public.sales_document d
  left join public.sales_line l on l.document_id = d.id and l.tenant_id = d.tenant_id
  group by d.id, d.tenant_id;
revoke all on public.sales_document_total from public, anon, authenticated;
grant select on public.sales_document_total to authenticated, service_role;

-- Numbers, defaults and the money rules for quotes and invoices.
create function app.guard_sales_document()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  yr text;
  next_no int;
  prefix text;
  terms int;
  valid_days int;
begin
  select s.payment_terms_days, s.quote_valid_days into terms, valid_days
    from public.books_setting s where s.tenant_id = new.tenant_id;
  terms := coalesce(terms, 30);
  valid_days := coalesce(valid_days, 30);

  if tg_op = 'INSERT' then
    if new.kind = 'invoice' and new.status <> 'draft' then
      raise exception 'an invoice starts as a draft' using errcode = '23514';
    end if;
    if new.kind in ('quote', 'order') then
      prefix := case new.kind when 'quote' then 'QUO' else 'SO' end;
      new.issue_date := coalesce(new.issue_date, current_date);
      if new.kind = 'quote' then
        new.valid_until := coalesce(new.valid_until, new.issue_date + valid_days);
      end if;
      yr := to_char(new.issue_date, 'YYYY');
      perform pg_advisory_xact_lock(hashtext(prefix || '_ref:' || new.tenant_id::text || ':' || yr));
      select coalesce(max(substring(d.ref from char_length(prefix) + 7 for 3)::int), 0) + 1 into next_no
        from public.sales_document d
        where d.tenant_id = new.tenant_id and d.ref like prefix || '-' || yr || '-%';
      if next_no > 999 then
        raise exception 'no % numbers left for %', new.kind, yr using errcode = '23514';
      end if;
      new.ref := prefix || '-' || yr || '-' || lpad(next_no::text, 3, '0');
    else
      new.ref := null;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.kind is distinct from old.kind then
    raise exception 'a document can''t change kind: make the order or invoice from it instead' using errcode = 'P0001';
  end if;
  if new.ref is distinct from old.ref and not (old.kind = 'invoice' and old.status = 'draft') then
    raise exception 'a document number can''t be changed' using errcode = 'P0001';
  end if;

  if old.kind in ('quote', 'order') then
    return new;
  end if;

  -- Invoices. Moving out of draft, or any change once issued, is for admins only.
  if (old.status <> 'draft' or new.status <> 'draft') and not (select app.is_admin()) then
    raise exception 'only an admin can issue, pay or void an invoice' using errcode = '42501';
  end if;

  if old.status = 'draft' then
    if new.status not in ('draft', 'issued') then
      raise exception 'issue the invoice first' using errcode = '23514';
    end if;
    if new.status = 'draft' then
      new.ref := null;
      return new;
    end if;
    -- Issuing: needs at least one line; gets its number and dates.
    if not exists (select 1 from public.sales_line l where l.document_id = new.id) then
      raise exception 'an invoice needs at least one line' using errcode = '23514';
    end if;
    new.issue_date := coalesce(new.issue_date, current_date);
    new.due_date := coalesce(new.due_date, new.issue_date + terms);
    yr := to_char(new.issue_date, 'YYYY');
    perform pg_advisory_xact_lock(hashtext('invoice_ref:' || new.tenant_id::text || ':' || yr));
    select coalesce(max(substring(d.ref from 10 for 3)::int), 0) + 1 into next_no
      from public.sales_document d
      where d.tenant_id = new.tenant_id and d.ref like 'INV-' || yr || '-%';
    if next_no > 999 then
      raise exception 'no invoice numbers left for %', yr using errcode = '23514';
    end if;
    new.ref := 'INV-' || yr || '-' || lpad(next_no::text, 3, '0');
    return new;
  end if;

  -- Issued, paid or void: only the status moves on, with its date or reason.
  if (new.organisation_id, new.contact_id, new.engagement_id, new.title, new.issue_date, new.due_date,
      new.customer_reference, new.notes, new.source_id)
     is distinct from
     (old.organisation_id, old.contact_id, old.engagement_id, old.title, old.issue_date, old.due_date,
      old.customer_reference, old.notes, old.source_id) then
    raise exception 'an issued invoice can''t be changed: void it and raise a new one' using errcode = 'P0001';
  end if;
  if new.status = old.status then
    if new.paid_on is distinct from old.paid_on or new.void_reason is distinct from old.void_reason then
      raise exception 'an issued invoice can''t be changed' using errcode = 'P0001';
    end if;
  elsif not (old.status = 'issued' and new.status in ('paid', 'void')) then
    raise exception 'an invoice can go from issued to paid or void, and no further' using errcode = '23514';
  elsif new.status = 'paid' and new.void_reason is not null then
    raise exception 'a paid invoice has no void reason' using errcode = '23514';
  elsif new.status = 'void' and new.paid_on is not null then
    raise exception 'a voided invoice has no payment date' using errcode = '23514';
  end if;
  return new;
end
$$;
revoke all on function app.guard_sales_document() from public, anon, authenticated;
create trigger aaa_guard_sales_document before insert or update on public.sales_document
  for each row execute function app.guard_sales_document();

-- Only drafts are deleted; an issued invoice stays for the record.
create function app.guard_sales_document_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' then
    raise exception 'only a draft can be deleted' using errcode = 'P0001';
  end if;
  return old;
end
$$;
revoke all on function app.guard_sales_document_delete() from public, anon, authenticated;
create trigger guard_sales_document_delete before delete on public.sales_document
  for each row execute function app.guard_sales_document_delete();

-- Lines change only while the document is open: a draft invoice or order, or a draft or sent quote.
create function app.guard_sales_line()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  doc_id uuid := case when tg_op = 'DELETE' then old.document_id else new.document_id end;
  d record;
begin
  if tg_op = 'UPDATE' and new.document_id is distinct from old.document_id then
    raise exception 'a line can''t move to another document' using errcode = 'P0001';
  end if;
  select kind, status into d from public.sales_document where id = doc_id;
  -- The document itself is being deleted (a draft): its lines go with it.
  if not found then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if (d.kind in ('invoice', 'order') and d.status <> 'draft')
     or (d.kind = 'quote' and d.status not in ('draft', 'sent')) then
    raise exception 'this % is closed for editing', d.kind using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
revoke all on function app.guard_sales_line() from public, anon, authenticated;
create trigger guard_sales_line before insert or update or delete on public.sales_line
  for each row execute function app.guard_sales_line();

-- A paid invoice's credit packs go onto the client's credit balance, dated the day it was paid.
alter table public.credit_ledger add column invoice_id uuid;
alter table public.credit_ledger
  add constraint credit_ledger_invoice_fkey foreign key (tenant_id, invoice_id)
  references public.sales_document (tenant_id, id);
create unique index credit_ledger_invoice_idx on public.credit_ledger (tenant_id, invoice_id)
  where invoice_id is not null;
comment on column public.credit_ledger.invoice_id is 'The paid invoice these credits were bought on.';

create function app.credits_from_paid_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pack_credits numeric;
  pack_net numeric;
  months int;
begin
  if new.kind <> 'invoice' or new.status <> 'paid' or old.status = 'paid' then
    return null;
  end if;
  select sum(l.quantity), sum(l.net) into pack_credits, pack_net
    from public.sales_line l where l.document_id = new.id and l.is_credits;
  if coalesce(pack_credits, 0) <= 0 then
    return null;
  end if;
  select f.credit_expiry_months into months from public.framework_setting f where f.tenant_id = new.tenant_id;
  -- Runs as the signed-in admin, so the ledger's own admin-only rule and audit apply.
  insert into public.credit_ledger
    (tenant_id, organisation_id, engagement_id, kind, credits, amount_gbp, occurred_on, expires_on, note, invoice_id)
  values
    (new.tenant_id, new.organisation_id, new.engagement_id, 'purchase', round(pack_credits, 1), pack_net,
     new.paid_on, (new.paid_on + make_interval(months => coalesce(months, 12)))::date,
     'Paid invoice ' || new.ref, new.id);
  return null;
end
$$;
revoke all on function app.credits_from_paid_invoice() from public, anon, authenticated;
create trigger credits_from_paid_invoice after update of status on public.sales_document
  for each row execute function app.credits_from_paid_invoice();

-- Money spent. "Personal" means paid by a director and owed back by the company.
create table public.expense (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  spent_on date not null,
  supplier text not null check (char_length(supplier) between 1 and 120),
  description text not null check (char_length(description) between 1 and 300),
  category_id uuid not null,
  net numeric(12, 2) not null check (net between 0 and 1000000),
  vat numeric(12, 2) not null default 0 check (vat between 0 and 1000000),
  total numeric(12, 2) generated always as (net + vat) stored,
  paid_by text not null default 'company' check (paid_by in ('company', 'personal')),
  engagement_id uuid,
  rechargeable boolean not null default false,
  receipt_url text check (receipt_url ~ '^https://' and char_length(receipt_url) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  check (vat <= net),
  check (not rechargeable or engagement_id is not null),
  foreign key (tenant_id, category_id) references public.expense_category (tenant_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete set null (engagement_id)
);
create index expense_date_idx on public.expense (tenant_id, spent_on);
create index expense_engagement_idx on public.expense (tenant_id, engagement_id);
comment on table public.expense is 'Business spending, with VAT, category and an optional engagement to recharge.';
select app.apply_spine_rules('public.expense', 'standard');

-- What has been sent to the accounting system, so nothing goes twice. Append-only; admins only.
create table public.books_sync (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  batch_id uuid not null,
  system text not null check (system in ('xero', 'quickbooks')),
  method text not null check (method in ('file', 'api')),
  record_type text not null check (record_type in ('invoice', 'expense')),
  record_id uuid not null,
  external_id text check (char_length(external_id) <= 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  unique (tenant_id, system, record_type, record_id)
);
create index books_sync_batch_idx on public.books_sync (tenant_id, batch_id);
comment on table public.books_sync is 'Invoices and expenses sent to the accounting system (append-only).';
select app.apply_spine_rules('public.books_sync', 'append_only');
create policy books_sync_insert_admin on public.books_sync for insert to authenticated
  with check (tenant_id = (select app.tenant_id()) and (select app.is_admin()));

-- Starting settings and categories. Accounts are the QuickBooks account names from the draft chart
-- of accounts (Mike chose QuickBooks on 13 Dec 2026); pl_group orders the management P&L.
create function app.seed_books(tenant uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.books_setting (tenant_id) values (tenant) on conflict (tenant_id) do nothing;
  insert into public.expense_category (tenant_id, name, account_code, pl_group, sort_order) values
    (tenant, 'Associates and subcontractors', 'Associates and subcontractors', 'direct', 10),
    (tenant, 'Client project software', 'Client project software', 'direct', 20),
    (tenant, 'Training and certification', 'Staff training', 'staff', 30),
    (tenant, 'Staff welfare', 'Staff welfare', 'staff', 40),
    (tenant, 'Rent and desk hire', 'Rent and desk hire', 'premises', 50),
    (tenant, 'Travel', 'Travel', 'travel', 60),
    (tenant, 'Accommodation', 'Accommodation', 'travel', 70),
    (tenant, 'Subsistence', 'Subsistence', 'travel', 80),
    (tenant, 'Mileage (own vehicle)', 'Mileage allowance', 'travel', 90),
    (tenant, 'Fuel (company vehicle only)', 'Fuel', 'travel', 100),
    (tenant, 'Parking and tolls', 'Parking and tolls', 'travel', 110),
    (tenant, 'Motor running costs (company vehicle)', 'Motor running costs', 'travel', 120),
    (tenant, 'Software and subscriptions', 'Software and subscriptions', 'it', 130),
    (tenant, 'AI services', 'AI services', 'it', 140),
    (tenant, 'Hosting and domains', 'Hosting and domains', 'it', 150),
    (tenant, 'Phone and internet', 'Phone and internet', 'it', 160),
    (tenant, 'Small IT equipment', 'Small IT equipment', 'it', 170),
    (tenant, 'Advertising and marketing', 'Advertising and marketing', 'marketing', 180),
    (tenant, 'Website', 'Website', 'marketing', 190),
    (tenant, 'Networking and events', 'Networking and events', 'marketing', 200),
    (tenant, 'Client entertaining', 'Client entertaining', 'marketing', 210),
    (tenant, 'Accountancy', 'Accountancy', 'professional', 220),
    (tenant, 'Legal fees', 'Legal fees', 'professional', 230),
    (tenant, 'Certification and audit', 'Certification and audit', 'professional', 240),
    (tenant, 'Insurance', 'Insurance', 'professional', 250),
    (tenant, 'Professional memberships', 'Professional memberships', 'professional', 260),
    (tenant, 'Company admin (Companies House, ICO)', 'Company admin', 'professional', 270),
    (tenant, 'Stationery and postage', 'Stationery, printing and postage', 'office', 280),
    (tenant, 'Books and research', 'Books and research', 'office', 290),
    (tenant, 'Bank and payment fees', 'Bank charges', 'finance', 300),
    (tenant, 'Other', 'Sundry expenses', 'other', 310)
  on conflict (tenant_id, name) do nothing;
end
$$;
revoke all on function app.seed_books(uuid) from public, anon, authenticated;

create function app.seed_books_for_new_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.seed_books(new.id);
  return new;
end
$$;
revoke all on function app.seed_books_for_new_tenant() from public, anon, authenticated;
create trigger seed_books after insert on public.tenant
  for each row execute function app.seed_books_for_new_tenant();

select set_config('app.source', 'system', true);
select app.seed_books(id) from public.tenant;
