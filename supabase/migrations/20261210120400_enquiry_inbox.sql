-- Website enquiries land here as the CRM's lead inbox (CRM-REQ-001 §7, brought forward so the
-- website's form has somewhere to go). The public website never touches the table: it calls
-- public.submit_enquiry(), which checks and stores one enquiry. Anonymous callers can't read
-- anything back.

create table public.enquiry (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  source text not null default 'website' check (source in ('website', 'manual')),
  name text not null check (char_length(name) between 1 and 120),
  company text check (char_length(company) <= 200),
  email text not null check (char_length(email) between 3 and 254),
  business_size text check (business_size in ('1-9', '10-49', '50-249', '250+')),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'closed')),
  contact_id uuid,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id)
);
create index enquiry_received_idx on public.enquiry (tenant_id, received_at desc);
create index enquiry_email_idx on public.enquiry (lower(email), received_at);
comment on table public.enquiry is 'Enquiries from the website form. data_class: personal.';

select app.apply_spine_rules('public.enquiry', 'standard');

-- Which tenant receives website enquiries: one row, set at hosted set-up (docs/HOSTING-RUNBOOK.md).
-- With no row, every submission is refused.
create table app.enquiry_inbox (
  only_row boolean primary key default true check (only_row),
  tenant_id uuid not null references public.tenant (id)
);
alter table app.enquiry_inbox enable row level security;
revoke all on app.enquiry_inbox from public, anon, authenticated;

-- The website form's one entry point. Returns true when stored. Refuses quietly (returns false)
-- for a filled honeypot field and for more than 3 enquiries from one email address in an hour,
-- so bots learn nothing. Bad input raises a check error (22023) the form can show generically.
create function public.submit_enquiry(
  p_name text,
  p_email text,
  p_message text,
  p_company text default null,
  p_business_size text default null,
  p_honeypot text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inbox uuid;
  clean_email text := lower(btrim(coalesce(p_email, '')));
begin
  if coalesce(p_honeypot, '') <> '' then
    return false;
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 120
     or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(clean_email) > 254
     or char_length(btrim(coalesce(p_message, ''))) not between 1 and 4000
     or char_length(coalesce(p_company, '')) > 200
     or (p_business_size is not null and p_business_size not in ('1-9', '10-49', '50-249', '250+')) then
    raise exception 'invalid enquiry' using errcode = '22023';
  end if;
  select tenant_id into inbox from app.enquiry_inbox;
  if inbox is null then
    raise exception 'enquiries are not open' using errcode = '55000';
  end if;
  if (select count(*) from public.enquiry e
      where lower(e.email) = clean_email and e.received_at > now() - interval '1 hour') >= 3 then
    return false;
  end if;
  perform set_config('app.source', 'system', true);
  insert into public.enquiry (tenant_id, source, name, company, email, business_size, message)
  values (inbox, 'website', btrim(p_name), nullif(btrim(coalesce(p_company, '')), ''), clean_email,
          p_business_size, btrim(p_message));
  return true;
end
$$;
revoke all on function public.submit_enquiry(text, text, text, text, text, text) from public;
grant execute on function public.submit_enquiry(text, text, text, text, text, text) to anon, authenticated;
