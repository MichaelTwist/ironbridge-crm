-- Follow-ups: when to chase a quote, and the next step on a deal. They feed the CRM dashboard's
-- "due today" and "due this week" lists, and Rivet's list_follow_ups tool.

alter table public.sales_document
  add column follow_up_on date,
  add constraint sales_document_follow_up_quote check (kind = 'quote' or follow_up_on is null);
comment on column public.sales_document.follow_up_on is
  'Quotes only: the day to chase the client. Set a week after sending unless chosen.';
create index sales_document_follow_up_idx on public.sales_document (tenant_id, follow_up_on)
  where kind = 'quote' and follow_up_on is not null;

-- When a quote is first marked sent with no follow-up date, chase it a week later (UK date).
create function app.default_quote_follow_up()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'quote' and new.status = 'sent' and new.follow_up_on is null
     and (tg_op = 'INSERT' or old.status is distinct from 'sent') then
    new.follow_up_on := (now() at time zone 'Europe/London')::date + 7;
  end if;
  return new;
end
$$;
create trigger default_quote_follow_up before insert or update on public.sales_document
  for each row execute function app.default_quote_follow_up();

alter table public.deal
  add column next_step text check (char_length(next_step) <= 200),
  add column next_step_on date;
comment on column public.deal.next_step is 'What happens next on the deal, e.g. "Call Ann about the proposal".';
create index deal_next_step_idx on public.deal (tenant_id, next_step_on) where next_step_on is not null;
