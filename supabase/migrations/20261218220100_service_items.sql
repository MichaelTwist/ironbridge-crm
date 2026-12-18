-- Service codes: a price list of standard services (Mike, 16 Dec 2026), e.g. DR = day rate,
-- FORGE = the framework delivered at a set price. An admin keeps the list in Settings; anyone
-- writing a quote, sales order or invoice picks a code on a line to fill in its description,
-- price and VAT. The line remembers the code, so sales can later be totalled by service.
-- Retire a code by hiding it (archived), never by deleting it, so old lines keep their code.

create table public.service_item (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9-]{0,19}$'),
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 500),
  unit text check (char_length(unit) between 1 and 20),
  unit_price numeric(12, 2) not null check (unit_price between 0 and 1000000),
  vat_code text not null default 'standard'
    check (vat_code in ('standard', 'reduced', 'zero', 'exempt', 'none')),
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, code)
);
comment on table public.service_item is
  'Service codes (price list) picked on quote, sales order and invoice lines. Admins keep the list.';
comment on column public.service_item.unit is
  'What one of it is, for the reader, e.g. "day", "hour" or "fixed price".';
select app.apply_spine_rules('public.service_item', 'admin');

alter table public.sales_line add column service_item_id uuid;
alter table public.sales_line add constraint sales_line_service_item_fkey
  foreign key (tenant_id, service_item_id) references public.service_item (tenant_id, id);
create index sales_line_service_item_idx on public.sales_line (tenant_id, service_item_id)
  where service_item_id is not null;
comment on column public.sales_line.service_item_id is
  'The service code the line was filled from, if any (quotes, orders and invoices).';
