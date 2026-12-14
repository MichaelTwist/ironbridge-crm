-- Quotes, orders and invoices no longer need a title (Mike, 14 Dec 2026): the number is the
-- identifier and the title becomes an optional reference of our own. The existing length check
-- (1 to 120 characters) still applies when one is given.
alter table public.sales_document alter column title drop not null;
comment on column public.sales_document.title is 'Optional own reference or description; the ref (QUO-/SO-/INV-) identifies the document.';
