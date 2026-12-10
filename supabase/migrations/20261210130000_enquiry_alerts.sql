-- Email and WhatsApp alerts for new website enquiries. A trigger on public.enquiry posts the new
-- enquiry's id (nothing else) to the notify-enquiry Edge Function, which looks the enquiry up and
-- sends the alerts. The function's address and a shared secret live in Supabase Vault. The secret
-- is generated here, inside the database, and the function checks it by asking the database
-- (public.check_enquiry_alert_secret), so no person ever has to copy it. With no address in the
-- Vault the trigger does nothing.
-- pg_net sends the request after the transaction commits, so a slow or failed alert never blocks
-- or loses an enquiry.

create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'enquiry_alert_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'enquiry_alert_secret',
      'Shared secret between the enquiry trigger and the notify-enquiry Edge Function');
  end if;
end
$$;

alter table public.enquiry
  add column alerted_email_at timestamptz,
  add column alerted_whatsapp_at timestamptz,
  add column alert_error text check (char_length(alert_error) <= 500);
comment on column public.enquiry.alert_error is 'Last alert failure, if any (no personal data).';

create function app.alert_new_enquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  fn_secret text;
begin
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'enquiry_alert_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'enquiry_alert_secret';
  if fn_url is null or fn_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := fn_url,
    body := jsonb_build_object('enquiry_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', fn_secret),
    timeout_milliseconds := 10000
  );
  return null;
end
$$;
revoke all on function app.alert_new_enquiry() from public, anon, authenticated;

create trigger zz_alert_new_enquiry after insert on public.enquiry
  for each row when (new.source = 'website')
  execute function app.alert_new_enquiry();

-- Where alerts go. One row per tenant, admins only (they hold a personal phone number).
create table public.alert_setting (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  alert_email text check (alert_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(alert_email) <= 254),
  whatsapp_number text check (whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  email_on boolean not null default true,
  whatsapp_on boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id),
  unique (tenant_id, id)
);
comment on table public.alert_setting is 'Where new-enquiry alerts are sent. data_class: personal.';
select app.apply_spine_rules('public.alert_setting', 'admin');
-- Members and viewers don't need to see the alert phone number.
drop policy alert_setting_select_own_tenant on public.alert_setting;
create policy alert_setting_select_own_tenant on public.alert_setting for select to authenticated
  using (tenant_id = (select app.tenant_id()) and (select app.is_admin()));

-- The Edge Function records what it sent. Only the service role may call this; the change shows
-- in the audit trail as 'system'.
create function public.record_enquiry_alert(
  p_id uuid,
  p_email_at timestamptz,
  p_whatsapp_at timestamptz,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.source', 'system', true);
  update public.enquiry
     set alerted_email_at = coalesce(alerted_email_at, p_email_at),
         alerted_whatsapp_at = coalesce(alerted_whatsapp_at, p_whatsapp_at),
         alert_error = left(p_error, 500)
   where id = p_id;
end
$$;
revoke all on function public.record_enquiry_alert(uuid, timestamptz, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.record_enquiry_alert(uuid, timestamptz, timestamptz, text)
  to service_role;

-- The Edge Function asks the database whether the secret it was sent is the right one.
create function public.check_enquiry_alert_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'enquiry_alert_secret'),
    false)
$$;
revoke all on function public.check_enquiry_alert_secret(text) from public, anon, authenticated;
grant execute on function public.check_enquiry_alert_secret(text) to service_role;
