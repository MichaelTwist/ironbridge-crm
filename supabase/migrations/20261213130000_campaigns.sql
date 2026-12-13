-- Marketing campaigns and tracked email.
--
-- Mailing lists are built from contacts. A campaign is one email to one list. When someone sends
-- it, public.queue_campaign() works out who may be emailed (address present, not archived, not
-- "do not contact", not unsubscribed, not bounced, and with consent when the campaign asks for
-- it) and queues one campaign_message per person. The send-campaign Edge Function picks the queue
-- up (pg_cron every minute, and straight away when a campaign is queued) and sends through Resend.
-- Resend calls the email-events Edge Function with deliveries, opens, clicks, bounces, spam
-- complaints and replies; those land in email_event and email_reply and show on the contact's
-- record. Every email carries an unsubscribe link (public.unsubscribe_email()), and an unsubscribe
-- or a spam complaint stops all future campaign email to that contact.
--
-- Users write lists, members, drafts and settings through RLS like every other table. Queued
-- messages, events and replies are written only by the functions below, so the send log is a
-- record of what really happened.

-- 1. Contact email status. Set by unsubscribes, complaints and hard bounces; a member can also
--    record an opt-out given by phone. Only an admin can clear an opt-out (the person must have
--    asked to hear from us again). A new email address clears a bounce.
alter table public.contact
  add column email_opt_out_at timestamptz,
  add column email_bounced_at timestamptz;
comment on column public.contact.email_opt_out_at is
  'When they unsubscribed from campaign email (or complained). No campaign email after this.';
comment on column public.contact.email_bounced_at is
  'When an email to this address bounced permanently. Cleared when the address changes.';

create function app.guard_contact_email_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    new.email_bounced_at := null;
  end if;
  if old.email_opt_out_at is not null and new.email_opt_out_at is null
     and auth.role() = 'authenticated' and not app.is_admin() then
    raise exception 'only an admin can clear an unsubscribe' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function app.guard_contact_email_status() from public, anon, authenticated;
create trigger guard_contact_email_status before update on public.contact
  for each row execute function app.guard_contact_email_status();

-- 2. Sending settings (admins). Nothing is sent until sending_on is ticked and the sender, reply
--    domain and footer are filled in.
create table public.email_setting (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  from_name text not null default 'IronBridge Applied Solutions'
    check (char_length(from_name) between 1 and 100 and from_name !~ '[<>"\r\n]'),
  from_email text check (from_email ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' and char_length(from_email) <= 254),
  reply_domain text check (reply_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$' and char_length(reply_domain) <= 200),
  forward_replies_to text check (forward_replies_to ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' and char_length(forward_replies_to) <= 254),
  footer_text text check (char_length(footer_text) <= 1000),
  sending_on boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id),
  unique (tenant_id, id),
  check (not sending_on or (from_email is not null and reply_domain is not null
                            and forward_replies_to is not null and footer_text is not null))
);
comment on table public.email_setting is 'Who campaign email comes from, where replies go, and the legal footer.';
select app.apply_spine_rules('public.email_setting', 'admin');

-- 3. Mailing lists and who is on them.
create table public.mailing_list (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id)
);
create index mailing_list_name_idx on public.mailing_list (tenant_id, lower(name));
comment on table public.mailing_list is 'A named group of contacts to send campaigns to.';
select app.apply_spine_rules('public.mailing_list', 'standard');

create table public.mailing_list_member (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  list_id uuid not null,
  contact_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, list_id, contact_id),
  foreign key (tenant_id, list_id) references public.mailing_list (tenant_id, id) on delete cascade,
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete cascade
);
create index mailing_list_member_contact_idx on public.mailing_list_member (tenant_id, contact_id);
comment on table public.mailing_list_member is 'Who is on a mailing list.';
select app.apply_spine_rules('public.mailing_list_member', 'standard');

-- 4. Campaigns. Drafts are edited freely; once queued a campaign is a record and can't change.
create table public.campaign (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  name text not null check (char_length(name) between 1 and 200),
  subject text not null check (char_length(subject) between 1 and 200),
  preheader text check (char_length(preheader) <= 200),
  body text not null check (char_length(body) between 1 and 20000),
  list_id uuid,
  consent_only boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent', 'stopped')),
  queued_at timestamptz,
  queued_by uuid,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, list_id) references public.mailing_list (tenant_id, id)
);
create index campaign_created_idx on public.campaign (tenant_id, created_at desc);
comment on table public.campaign is 'A marketing email to a mailing list (lib/campaign-email.ts renders it).';
select app.apply_spine_rules('public.campaign', 'standard');

-- Signed-in users can create and edit drafts only. Status and send times change only inside the
-- functions below, which set app.campaign_change for their own transaction.
create function app.guard_campaign()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  trusted boolean := coalesce(current_setting('app.campaign_change', true), '') = 'on'
                     or auth.role() is distinct from 'authenticated';
begin
  if trusted then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.queued_at is not null or new.queued_by is not null
       or new.finished_at is not null then
      raise exception 'a new campaign starts as a draft' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status <> 'draft' then
    raise exception 'a sent campaign can''t be changed or deleted' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.status is distinct from old.status
       or new.queued_at is distinct from old.queued_at or new.queued_by is distinct from old.queued_by
       or new.finished_at is distinct from old.finished_at) then
    raise exception 'use Send to send a campaign' using errcode = '42501';
  end if;
  return coalesce(new, old);
end
$$;
revoke all on function app.guard_campaign() from public, anon, authenticated;
create trigger guard_campaign before insert or update or delete on public.campaign
  for each row execute function app.guard_campaign();

-- 5. One row per person a campaign goes to: the send log. Read-only for signed-in users.
create table public.campaign_message (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  campaign_id uuid not null,
  contact_id uuid not null,
  email text not null check (char_length(email) between 3 and 254),
  -- In the unsubscribe link and the reply address; random, so neither can be guessed.
  token text not null unique check (token ~ '^[0-9a-f]{48}$'),
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'cancelled')),
  provider_id text unique check (char_length(provider_id) <= 100),
  error text check (char_length(error) <= 500),
  claimed_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  first_opened_at timestamptz,
  open_count integer not null default 0,
  first_clicked_at timestamptz,
  click_count integer not null default 0,
  replied_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  unique (tenant_id, campaign_id, contact_id),
  foreign key (tenant_id, campaign_id) references public.campaign (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id)
);
create index campaign_message_queue_idx on public.campaign_message (status, created_at)
  where status in ('queued', 'sending');
create index campaign_message_contact_idx on public.campaign_message (tenant_id, contact_id);
comment on table public.campaign_message is 'Campaign send log: one row per recipient. data_class: personal.';
select app.apply_spine_rules('public.campaign_message', 'standard');
drop policy campaign_message_insert_own_tenant on public.campaign_message;
drop policy campaign_message_update_own_tenant on public.campaign_message;
drop policy campaign_message_delete_own_tenant on public.campaign_message;
revoke insert, update, delete on table public.campaign_message from authenticated;

-- 6. What happened to each email (from Resend's webhooks, the unsubscribe page and replies).
create table public.email_event (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  message_id uuid not null,
  campaign_id uuid not null,
  contact_id uuid not null,
  kind text not null check (kind in ('sent', 'delivered', 'delayed', 'opened', 'clicked', 'bounced',
                                     'complained', 'failed', 'replied', 'unsubscribed')),
  url text check (char_length(url) <= 2000),
  detail text check (char_length(detail) <= 500),
  occurred_at timestamptz not null default now(),
  -- The webhook's own id, so a retried webhook is counted once.
  provider_event_id text unique check (char_length(provider_event_id) <= 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, message_id) references public.campaign_message (tenant_id, id),
  foreign key (tenant_id, campaign_id) references public.campaign (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id)
);
create index email_event_contact_idx on public.email_event (tenant_id, contact_id, occurred_at desc);
create index email_event_message_idx on public.email_event (tenant_id, message_id, occurred_at);
comment on table public.email_event is 'Deliveries, opens, clicks, bounces, replies and unsubscribes. Append-only.';
select app.apply_spine_rules('public.email_event', 'append_only');
revoke insert on table public.email_event from authenticated;

-- 7. Replies to campaign emails, kept on the contact's record and forwarded to a real inbox.
create table public.email_reply (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  message_id uuid not null,
  campaign_id uuid not null,
  contact_id uuid not null,
  from_email text not null check (char_length(from_email) <= 320),
  subject text check (char_length(subject) <= 500),
  body_text text check (char_length(body_text) <= 50000),
  received_at timestamptz not null default now(),
  provider_id text not null unique check (char_length(provider_id) <= 100),
  forwarded_at timestamptz,
  forward_error text check (char_length(forward_error) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, message_id) references public.campaign_message (tenant_id, id),
  foreign key (tenant_id, campaign_id) references public.campaign (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id) on delete cascade
);
create index email_reply_contact_idx on public.email_reply (tenant_id, contact_id, received_at desc);
comment on table public.email_reply is 'Replies to campaign emails. data_class: personal.';
select app.apply_spine_rules('public.email_reply', 'standard');
-- Replies come only from the Edge Function; a writer may delete one (for example on an erasure request).
drop policy email_reply_insert_own_tenant on public.email_reply;
drop policy email_reply_update_own_tenant on public.email_reply;
revoke insert, update on table public.email_reply from authenticated;

-- 8. Who may be emailed. Null means yes; otherwise the reason, in the words the app shows.
create function app.email_block_reason(c public.contact, consent_only boolean)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when c.email is null or c.email !~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' then 'no_email'
    when c.archived_at is not null then 'archived'
    when c.do_not_contact then 'do_not_contact'
    when c.email_opt_out_at is not null then 'unsubscribed'
    when c.email_bounced_at is not null then 'bounced'
    when consent_only and c.lawful_basis <> 'consent' then 'no_consent'
  end
$$;
grant execute on function app.email_block_reason(public.contact, boolean) to authenticated, service_role;

-- Who a draft would go to, as the signed-in user sees it (RLS applies).
create function public.campaign_audience(p_list uuid, p_consent_only boolean default false)
returns table (contact_id uuid, first_name text, last_name text, organisation text, email text,
               blocked text)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id, c.first_name, c.last_name, o.name, c.email, app.email_block_reason(c, p_consent_only)
  from public.mailing_list_member m
  join public.contact c on c.tenant_id = m.tenant_id and c.id = m.contact_id
  left join public.organisation o on o.tenant_id = c.tenant_id and o.id = c.organisation_id
  where m.list_id = p_list
  order by c.last_name, c.first_name
$$;
grant execute on function public.campaign_audience(uuid, boolean) to authenticated;

-- 9. Sending. Asks the send-campaign Edge Function to work through the queue. With no address in
--    Vault ('campaign_send_url') this does nothing; the queue waits.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'campaign_send_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'campaign_send_secret',
      'Shared secret between the campaign queue and the send-campaign Edge Function');
  end if;
end
$$;

create function app.request_campaign_send()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  fn_secret text;
begin
  if not exists (select 1 from public.campaign_message where status = 'queued') then
    return;
  end if;
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'campaign_send_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'campaign_send_secret';
  if fn_url is null or fn_secret is null then
    return;
  end if;
  perform net.http_post(
    url := fn_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-campaign-secret', fn_secret),
    timeout_milliseconds := 120000
  );
end
$$;
revoke all on function app.request_campaign_send() from public, anon, authenticated;

-- Sends a draft: queues one message per person who may be emailed and returns how many. The
-- signed-in user's own write (audited as them). Refuses viewers, non-drafts, an empty audience
-- and a tenant whose sending isn't set up.
create function public.queue_campaign(p_campaign uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t uuid := app.tenant_id();
  camp public.campaign;
  queued integer;
begin
  if t is null or not app.can_write() then
    raise exception 'your role can''t send campaigns' using errcode = '42501';
  end if;
  select * into camp from public.campaign where id = p_campaign and tenant_id = t for update;
  if camp.id is null then
    raise exception 'campaign not found' using errcode = 'P0002';
  end if;
  if camp.status <> 'draft' then
    raise exception 'this campaign has already been sent' using errcode = '55000';
  end if;
  if camp.list_id is null then
    raise exception 'choose a mailing list first' using errcode = '22023';
  end if;
  if not exists (select 1 from public.email_setting s where s.tenant_id = t and s.sending_on) then
    raise exception 'email sending is not set up yet' using errcode = '55000';
  end if;

  insert into public.campaign_message (tenant_id, campaign_id, contact_id, email, token)
  select t, camp.id, x.id, x.email, encode(extensions.gen_random_bytes(24), 'hex')
  from (
    -- One email per address, even if two contacts share it.
    select distinct on (lower(c.email)) c.id, lower(btrim(c.email)) as email
    from public.mailing_list_member m
    join public.contact c on c.tenant_id = m.tenant_id and c.id = m.contact_id
    where m.tenant_id = t and m.list_id = camp.list_id
      and app.email_block_reason(c, camp.consent_only) is null
    order by lower(c.email), c.created_at
  ) x;
  get diagnostics queued = row_count;
  if queued = 0 then
    raise exception 'no one on this list can be emailed' using errcode = '22023';
  end if;

  perform set_config('app.campaign_change', 'on', true);
  update public.campaign
     set status = 'sending', queued_at = now(), queued_by = auth.uid()
   where id = camp.id;
  perform set_config('app.campaign_change', '', true);
  perform app.request_campaign_send();
  return queued;
end
$$;
revoke all on function public.queue_campaign(uuid) from public, anon, authenticated;
grant execute on function public.queue_campaign(uuid) to authenticated;

-- Stops a campaign that is still sending: anything not yet sent is cancelled.
create function public.stop_campaign(p_campaign uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t uuid := app.tenant_id();
  n integer;
begin
  if t is null or not app.can_write() then
    raise exception 'your role can''t stop campaigns' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign where id = p_campaign and tenant_id = t and status = 'sending') then
    raise exception 'this campaign isn''t sending' using errcode = '55000';
  end if;
  update public.campaign_message set status = 'cancelled'
   where tenant_id = t and campaign_id = p_campaign and status = 'queued';
  get diagnostics n = row_count;
  perform set_config('app.campaign_change', 'on', true);
  update public.campaign set status = 'stopped', finished_at = now() where id = p_campaign;
  perform set_config('app.campaign_change', '', true);
  return n;
end
$$;
revoke all on function public.stop_campaign(uuid) from public, anon, authenticated;
grant execute on function public.stop_campaign(uuid) to authenticated;

-- 10. The Edge Functions' calls. Service role only; audited as 'system'.
create function public.check_campaign_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'campaign_send_secret'),
    false)
$$;
revoke all on function public.check_campaign_secret(text) from public, anon, authenticated;
grant execute on function public.check_campaign_secret(text) to service_role;

-- Takes up to p_limit queued messages to send, with everything needed to write them. A message
-- whose contact has since opted out, bounced or been marked "do not contact" is cancelled instead.
-- A message claimed but never recorded (the function stopped part-way) is marked failed after
-- 30 minutes rather than sent twice.
create function public.claim_campaign_messages(p_limit integer)
returns table (
  message_id uuid, tenant_id uuid, campaign_id uuid, token text, email text,
  first_name text, last_name text, organisation text,
  subject text, preheader text, body text,
  from_name text, from_email text, reply_domain text, footer_text text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform set_config('app.source', 'system', true);
  update public.campaign_message m
     set status = 'failed', error = 'send result unknown: not retried, to avoid a duplicate'
   where m.status = 'sending' and m.claimed_at < now() - interval '30 minutes';

  update public.campaign_message m
     set status = 'cancelled', error = 'contact can no longer be emailed'
    from public.contact c, public.campaign k
   where m.status = 'queued' and c.tenant_id = m.tenant_id and c.id = m.contact_id
     and k.tenant_id = m.tenant_id and k.id = m.campaign_id
     and app.email_block_reason(c, k.consent_only) is not null;

  return query
  with picked as (
    select m.id
    from public.campaign_message m
    join public.email_setting s on s.tenant_id = m.tenant_id and s.sending_on
    where m.status = 'queued'
    order by m.created_at
    limit least(greatest(p_limit, 1), 500)
    for update of m skip locked
  ), claimed as (
    update public.campaign_message m
       set status = 'sending', claimed_at = now()
      from picked
     where m.id = picked.id
    returning m.*
  )
  select cl.id, cl.tenant_id, cl.campaign_id, cl.token, cl.email,
         c.first_name, c.last_name, o.name,
         k.subject, k.preheader, k.body,
         s.from_name, s.from_email, s.reply_domain, s.footer_text
  from claimed cl
  join public.contact c on c.tenant_id = cl.tenant_id and c.id = cl.contact_id
  left join public.organisation o on o.tenant_id = c.tenant_id and o.id = c.organisation_id
  join public.campaign k on k.tenant_id = cl.tenant_id and k.id = cl.campaign_id
  join public.email_setting s on s.tenant_id = cl.tenant_id;
end
$$;
revoke all on function public.claim_campaign_messages(integer) from public, anon, authenticated;
grant execute on function public.claim_campaign_messages(integer) to service_role;

-- Records what Resend said for each message: [{"id": uuid, "provider_id": text | null,
-- "error": text | null}]. Campaigns with nothing left to send are marked sent.
create function public.record_campaign_sends(p_results jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  msg public.campaign_message;
begin
  perform set_config('app.source', 'system', true);
  for r in select * from jsonb_array_elements(p_results) loop
    update public.campaign_message
       set status = case when r ->> 'provider_id' is not null then 'sent' else 'failed' end,
           provider_id = left(r ->> 'provider_id', 100),
           error = left(r ->> 'error', 500),
           sent_at = case when r ->> 'provider_id' is not null then now() end
     where id = (r ->> 'id')::uuid and status = 'sending'
    returning * into msg;
    if msg.id is not null then
      insert into public.email_event (tenant_id, message_id, campaign_id, contact_id, kind, detail)
      values (msg.tenant_id, msg.id, msg.campaign_id, msg.contact_id,
              case when msg.status = 'sent' then 'sent' else 'failed' end, msg.error);
    end if;
  end loop;

  perform set_config('app.campaign_change', 'on', true);
  update public.campaign k
     set status = 'sent', finished_at = now()
   where k.status = 'sending'
     and not exists (select 1 from public.campaign_message m
                     where m.tenant_id = k.tenant_id and m.campaign_id = k.id
                       and m.status in ('queued', 'sending'));
  perform set_config('app.campaign_change', '', true);
end
$$;
revoke all on function public.record_campaign_sends(jsonb) from public, anon, authenticated;
grant execute on function public.record_campaign_sends(jsonb) to service_role;

-- One webhook event from Resend. Returns false when the email isn't a campaign email or the event
-- was already recorded (Resend retries). A permanent bounce marks the address bounced; a spam
-- complaint counts as an unsubscribe.
create function public.record_email_event(
  p_event_id text,
  p_kind text,
  p_provider_id text,
  p_at timestamptz,
  p_url text default null,
  p_detail text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.campaign_message;
  at_time timestamptz := coalesce(p_at, now());
begin
  if p_kind not in ('delivered', 'delayed', 'opened', 'clicked', 'bounced', 'complained', 'failed') then
    return false;
  end if;
  select * into m from public.campaign_message where provider_id = p_provider_id;
  if m.id is null then
    return false;
  end if;
  perform set_config('app.source', 'system', true);
  insert into public.email_event
    (tenant_id, message_id, campaign_id, contact_id, kind, url, detail, occurred_at, provider_event_id)
  values (m.tenant_id, m.id, m.campaign_id, m.contact_id, p_kind,
          case when p_url ~* '^https?://' then left(p_url, 2000) end, left(p_detail, 500), at_time,
          left(p_event_id, 200))
  on conflict (provider_event_id) do nothing;
  if not found then
    return false;
  end if;

  update public.campaign_message set
    status = case
      when p_kind = 'bounced' then 'bounced'
      when p_kind = 'complained' then 'complained'
      when p_kind = 'failed' and status in ('sending', 'sent') then 'failed'
      when p_kind = 'delivered' and status = 'sent' then 'delivered'
      else status end,
    delivered_at = case when p_kind = 'delivered' then coalesce(delivered_at, at_time) else delivered_at end,
    first_opened_at = case when p_kind = 'opened' then least(coalesce(first_opened_at, at_time), at_time) else first_opened_at end,
    open_count = open_count + (p_kind = 'opened')::int,
    first_clicked_at = case when p_kind = 'clicked' then least(coalesce(first_clicked_at, at_time), at_time) else first_clicked_at end,
    click_count = click_count + (p_kind = 'clicked')::int,
    error = case when p_kind in ('bounced', 'failed') then left(coalesce(p_detail, p_kind), 500) else error end
  where id = m.id;

  if p_kind = 'bounced' then
    update public.contact set email_bounced_at = coalesce(email_bounced_at, at_time)
     where tenant_id = m.tenant_id and id = m.contact_id and lower(btrim(email)) = m.email;
  elsif p_kind = 'complained' then
    update public.contact set email_opt_out_at = coalesce(email_opt_out_at, at_time)
     where tenant_id = m.tenant_id and id = m.contact_id;
  end if;
  return true;
end
$$;
revoke all on function public.record_email_event(text, text, text, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.record_email_event(text, text, text, timestamptz, text, text)
  to service_role;

-- A reply arrived at r-<token>@<reply domain>. Keeps it and returns where to forward it (null
-- when the token is unknown or the reply was already recorded).
create function public.record_email_reply(
  p_token text,
  p_provider_id text,
  p_from text,
  p_subject text,
  p_body text,
  p_at timestamptz
)
returns table (reply_id uuid, forward_to text, from_name text, from_email text,
               contact_id uuid, contact_name text, campaign_name text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  m public.campaign_message;
  rid uuid;
begin
  select * into m from public.campaign_message where token = lower(p_token);
  if m.id is null then
    return;
  end if;
  perform set_config('app.source', 'system', true);
  insert into public.email_reply
    (tenant_id, message_id, campaign_id, contact_id, from_email, subject, body_text, received_at, provider_id)
  values (m.tenant_id, m.id, m.campaign_id, m.contact_id, left(coalesce(p_from, ''), 320),
          left(p_subject, 500), left(p_body, 50000), coalesce(p_at, now()), left(p_provider_id, 100))
  on conflict (provider_id) do nothing
  returning id into rid;
  if rid is null then
    return;
  end if;
  update public.campaign_message set replied_at = coalesce(replied_at, coalesce(p_at, now()))
   where id = m.id;
  insert into public.email_event (tenant_id, message_id, campaign_id, contact_id, kind, occurred_at, provider_event_id)
  values (m.tenant_id, m.id, m.campaign_id, m.contact_id, 'replied', coalesce(p_at, now()),
          'reply:' || left(p_provider_id, 100))
  on conflict (provider_event_id) do nothing;

  return query
  select rid, s.forward_replies_to, s.from_name, s.from_email, c.id,
         c.first_name || ' ' || c.last_name, k.name
  from public.email_setting s
  join public.contact c on c.tenant_id = m.tenant_id and c.id = m.contact_id
  join public.campaign k on k.tenant_id = m.tenant_id and k.id = m.campaign_id
  where s.tenant_id = m.tenant_id;
end
$$;
revoke all on function public.record_email_reply(text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_email_reply(text, text, text, text, text, timestamptz)
  to service_role;

create function public.record_reply_forward(p_reply uuid, p_ok boolean, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.source', 'system', true);
  update public.email_reply
     set forwarded_at = case when p_ok then now() end, forward_error = left(p_error, 500)
   where id = p_reply;
end
$$;
revoke all on function public.record_reply_forward(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.record_reply_forward(uuid, boolean, text) to service_role;

-- 11. Unsubscribe. The link in every email (and the one-click button mail apps show) calls this
--     with the message's token. Anyone holding the link may use it; it reveals nothing and is safe
--     to repeat. Returns true when the token is known.
create function public.unsubscribe_email(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.campaign_message;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then
    return false;
  end if;
  select * into m from public.campaign_message where token = p_token;
  if m.id is null then
    return false;
  end if;
  if m.unsubscribed_at is not null then
    return true;
  end if;
  perform set_config('app.source', 'system', true);
  update public.campaign_message set unsubscribed_at = now() where id = m.id;
  update public.contact set email_opt_out_at = coalesce(email_opt_out_at, now())
   where tenant_id = m.tenant_id and id = m.contact_id;
  insert into public.email_event (tenant_id, message_id, campaign_id, contact_id, kind)
  values (m.tenant_id, m.id, m.campaign_id, m.contact_id, 'unsubscribed');
  return true;
end
$$;
revoke all on function public.unsubscribe_email(text) from public;
grant execute on function public.unsubscribe_email(text) to anon, authenticated;

-- 12. Work through the queue every minute (a campaign also starts straight away when queued).
select cron.schedule('campaign-send', '* * * * *', 'select app.request_campaign_send()');
