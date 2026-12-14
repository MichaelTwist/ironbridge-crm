-- Purchasing (accounts payable) in Books: purchase orders and supplier bills (Mike, 14 Dec 2026).
--
-- They are two more kinds of finance document alongside quotes, sales orders and invoices, so
-- they share the same lines, totals, line editor and printed layout. The organisation on a
-- purchase document is the supplier.
--
--   * Purchase order: PO-YYYY-NNN when created; draft, sent, received or cancelled. Lines are
--     fixed once it leaves draft.
--   * Supplier bill: BILL-YYYY-NNN when entered (customer_reference holds the supplier's own
--     invoice number). Anyone who can write in Books drafts one; only an admin approves it, marks
--     it paid or voids it. Approval needs at least one line, each with an expense category (the
--     QuickBooks account), and locks it, like an issued invoice.
--   * Both belong to the Books module (app.can_write('books')); CRM-only people can't see them.

-- 1. Kinds, statuses and numbers.
alter table public.sales_document drop constraint sales_document_kind_check;
alter table public.sales_document add constraint sales_document_kind_check
  check (kind in ('quote', 'order', 'invoice', 'purchase_order', 'bill'));

alter table public.sales_document drop constraint sales_document_check;
alter table public.sales_document add constraint sales_document_status_check
  check ((kind = 'quote' and status in ('draft', 'sent', 'accepted', 'declined'))
      or (kind = 'order' and status in ('draft', 'confirmed', 'completed', 'cancelled'))
      or (kind = 'invoice' and status in ('draft', 'issued', 'paid', 'void'))
      or (kind = 'purchase_order' and status in ('draft', 'sent', 'received', 'cancelled'))
      or (kind = 'bill' and status in ('draft', 'approved', 'paid', 'void')));

alter table public.sales_document drop constraint sales_document_check1;
alter table public.sales_document add constraint sales_document_ref_check
  check ((kind = 'quote' and ref ~ '^QUO-[0-9]{4}-[0-9]{3}$')
      or (kind = 'order' and ref ~ '^SO-[0-9]{4}-[0-9]{3}$')
      or (kind = 'purchase_order' and ref ~ '^PO-[0-9]{4}-[0-9]{3}$')
      or (kind = 'bill' and ref ~ '^BILL-[0-9]{4}-[0-9]{3}$')
      or (kind = 'invoice' and status = 'draft' and ref is null)
      or (kind = 'invoice' and status <> 'draft' and ref ~ '^INV-[0-9]{4}-[0-9]{3}$'));

alter table public.sales_document drop constraint sales_document_check2;
alter table public.sales_document add constraint sales_document_paid_void_check
  check (kind in ('invoice', 'bill') or (paid_on is null and void_reason is null));

comment on table public.sales_document is
  'Finance documents: quotes (QUO-), sales orders (SO-), invoices (INV-, numbered at issue), purchase orders (PO-) and supplier bills (BILL-).';
comment on column public.sales_document.organisation_id is
  'The client on a quote, order or invoice; the supplier on a purchase order or bill.';
comment on column public.sales_document.customer_reference is
  'The other side''s reference: the client''s purchase order number, or the supplier''s invoice number on a bill.';

-- 2. Purchase lines carry the expense category, which decides the account in QuickBooks.
alter table public.sales_line add column category_id uuid;
alter table public.sales_line add constraint sales_line_category_fkey
  foreign key (tenant_id, category_id) references public.expense_category (tenant_id, id);
comment on column public.sales_line.category_id is
  'Purchase orders and bills only: the expense category (and so the accounting account) of the line.';

-- 3. Numbers, defaults and the money rules, now for all five kinds.
create or replace function app.guard_sales_document()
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
  posted text;
begin
  select s.payment_terms_days, s.quote_valid_days into terms, valid_days
    from public.books_setting s where s.tenant_id = new.tenant_id;
  terms := coalesce(terms, 30);
  valid_days := coalesce(valid_days, 30);

  if tg_op = 'INSERT' then
    if new.kind in ('invoice', 'bill') and new.status <> 'draft' then
      raise exception 'an % starts as a draft', new.kind using errcode = '23514';
    end if;
    if new.kind = 'invoice' then
      new.ref := null;
      return new;
    end if;
    prefix := case new.kind when 'quote' then 'QUO' when 'order' then 'SO'
                            when 'purchase_order' then 'PO' else 'BILL' end;
    new.issue_date := coalesce(new.issue_date, current_date);
    if new.kind = 'quote' then
      new.valid_until := coalesce(new.valid_until, new.issue_date + valid_days);
    end if;
    if new.kind = 'bill' then
      new.due_date := coalesce(new.due_date, new.issue_date + 30);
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
    return new;
  end if;

  -- UPDATE
  if new.kind is distinct from old.kind then
    raise exception 'a document can''t change kind: make the order or invoice from it instead' using errcode = 'P0001';
  end if;
  if new.ref is distinct from old.ref and not (old.kind = 'invoice' and old.status = 'draft') then
    raise exception 'a document number can''t be changed' using errcode = 'P0001';
  end if;

  if old.kind in ('quote', 'order', 'purchase_order') then
    return new;
  end if;

  -- Invoices and bills. Moving out of draft, or any change once posted, is for admins only.
  posted := case old.kind when 'invoice' then 'issued' else 'approved' end;
  if (old.status <> 'draft' or new.status <> 'draft') and not (select app.is_admin()) then
    raise exception 'only an admin can % or pay an %, or void it',
      case old.kind when 'invoice' then 'issue' else 'approve' end, old.kind using errcode = '42501';
  end if;

  if old.status = 'draft' then
    if new.status not in ('draft', posted) then
      raise exception '% the % first', case old.kind when 'invoice' then 'issue' else 'approve' end,
        old.kind using errcode = '23514';
    end if;
    if new.status = 'draft' then
      if old.kind = 'invoice' then new.ref := null; end if;
      return new;
    end if;
    if not exists (select 1 from public.sales_line l where l.document_id = new.id) then
      raise exception 'an % needs at least one line', old.kind using errcode = '23514';
    end if;
    if old.kind = 'bill' then
      if exists (select 1 from public.sales_line l where l.document_id = new.id and l.category_id is null) then
        raise exception 'every line of a bill needs a category' using errcode = '23514';
      end if;
      new.due_date := coalesce(new.due_date, new.issue_date + 30);
      return new;
    end if;
    -- Issuing an invoice: it gets its number and dates.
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

  -- Posted, paid or void: only the status moves on, with its date or reason.
  if (new.organisation_id, new.contact_id, new.engagement_id, new.title, new.issue_date, new.due_date,
      new.customer_reference, new.notes, new.source_id)
     is distinct from
     (old.organisation_id, old.contact_id, old.engagement_id, old.title, old.issue_date, old.due_date,
      old.customer_reference, old.notes, old.source_id) then
    raise exception 'an % can''t be changed once %: void it and enter a new one', old.kind, posted
      using errcode = 'P0001';
  end if;
  if new.status = old.status then
    if new.paid_on is distinct from old.paid_on or new.void_reason is distinct from old.void_reason then
      raise exception 'an % can''t be changed once %', old.kind, posted using errcode = 'P0001';
    end if;
  elsif not (old.status = posted and new.status in ('paid', 'void')) then
    raise exception 'an % can go from % to paid or void, and no further', old.kind, posted
      using errcode = '23514';
  elsif new.status = 'paid' and new.void_reason is not null then
    raise exception 'a paid % has no void reason', old.kind using errcode = '23514';
  elsif new.status = 'void' and new.paid_on is not null then
    raise exception 'a voided % has no payment date', old.kind using errcode = '23514';
  end if;
  return new;
end
$$;

-- Lines change only while the document is open: a draft (any kind), or a sent quote.
create or replace function app.guard_sales_line()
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
  if (d.kind <> 'quote' and d.status <> 'draft')
     or (d.kind = 'quote' and d.status not in ('draft', 'sent')) then
    raise exception 'this % is closed for editing', replace(d.kind, '_', ' ') using errcode = 'P0001';
  end if;
  if tg_op <> 'DELETE' and new.is_credits and d.kind in ('purchase_order', 'bill') then
    raise exception 'credit packs are for sales documents only' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;

-- 4. Who can see and change them: purchase documents belong to Books alone.
create or replace function app.can_write_sales_kind(kind text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select case when kind in ('invoice', 'purchase_order', 'bill') then app.can_write('books')
              else app.can_write('crm') end
$$;

create function app.can_read_sales_kind(kind text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select case when kind in ('purchase_order', 'bill') then app.can_read('books')
              else app.can_read('crm') or app.can_read('books') end
$$;
grant execute on function app.can_read_sales_kind(text) to authenticated, service_role;

drop policy sales_document_select_own_tenant on public.sales_document;
create policy sales_document_select_own_tenant on public.sales_document for select to authenticated
  using (tenant_id = (select app.tenant_id()) and app.can_read_sales_kind(kind));

-- A line is readable when its document is (the document's own rules apply in the sub-query).
drop policy sales_line_select_own_tenant on public.sales_line;
create policy sales_line_select_own_tenant on public.sales_line for select to authenticated
  using (tenant_id = (select app.tenant_id())
         and exists (select 1 from public.sales_document d where d.id = document_id));

-- 5. Bills go to the accounting system like invoices and expenses.
alter table public.books_sync drop constraint books_sync_record_type_check;
alter table public.books_sync add constraint books_sync_record_type_check
  check (record_type in ('invoice', 'expense', 'bill'));
