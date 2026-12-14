-- Rivet's morning digest. On weekdays at 7am UK time, pg_cron asks the morning-digest Edge
-- Function to build each tenant's digest (lib/morning-digest.ts: today's diary, follow-ups due,
-- overdue invoices, late tasks, new enquiries) and email it to the alert address in Settings.
-- Nothing is stored and nothing goes to clients. Same pattern as the Monday report: the function's
-- address and a generated shared secret live in Vault.

-- 1. Whether to email the digest (Settings; admins only, like the other alert settings).
alter table public.alert_setting add column digest_email_on boolean not null default true;
comment on column public.alert_setting.digest_email_on is 'Email the morning digest at 7am on weekdays.';

-- 2. The shared secret, generated here so no person copies it.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'morning_digest_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'morning_digest_secret',
      'Shared secret between the morning digest schedule and the morning-digest Edge Function');
  end if;
end
$$;

create function public.check_morning_digest_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'morning_digest_secret'),
    false)
$$;
revoke all on function public.check_morning_digest_secret(text) from public, anon, authenticated;
grant execute on function public.check_morning_digest_secret(text) to service_role;

-- 3. The schedule. pg_cron runs in UTC, so it fires at 06:00 and 07:00 UTC Monday to Friday and
--    the function goes ahead only when it is 7am in London. With no address in Vault
--    ('morning_digest_url') this does nothing.
create function app.request_morning_digest()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  fn_secret text;
begin
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'morning_digest_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'morning_digest_secret';
  if fn_url is null or fn_secret is null then
    return;
  end if;
  perform net.http_post(
    url := fn_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-digest-secret', fn_secret),
    timeout_milliseconds := 60000
  );
end
$$;
revoke all on function app.request_morning_digest() from public, anon, authenticated;

select cron.schedule('morning-digest', '0 6,7 * * 1-5', 'select app.request_morning_digest()');
