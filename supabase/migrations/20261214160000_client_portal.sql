-- Client portal (phase 5b; design approved by Mike 14 Dec 2026, CRM-DEC-001 D16 and D17).
--
-- How it stays safe:
--   * A client is NOT a staff user. Their sign-in carries no tenant_id, so app.tenant_id() is null
--     for them and every staff table (row-level rules) shows them nothing.
--   * Only an admin gives access, to one contact at a time (public.portal_access). The contact's
--     email is copied; the client signs in with that email (code by email) plus an authenticator
--     app, the same two steps as staff.
--   * A client reads only through public.portal_view(): one function that returns their own
--     organisation's progress and prepaid time, column by column. No internal notes, time sheet
--     notes, costs, owners or other clients. Nothing else is granted to them.
--   * A client signs off a finished stage gate through public.portal_sign_gate(), and can withdraw
--     it with public.portal_withdraw_gate(). Sign-offs are append-only and audited.
--   * An invite creates the client's sign-in through the portal-invite Edge Function (service role,
--     called by the database with a shared secret), so the web app never holds the service key.

-- 1. Who may use the portal.
create table public.portal_access (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id),
  organisation_id uuid not null,
  contact_id uuid not null,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
                             and char_length(email) <= 254),
  account_ready_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, organisation_id) references public.organisation (tenant_id, id),
  foreign key (tenant_id, contact_id) references public.contact (tenant_id, id)
);
-- One live access per email anywhere, so a sign-in always means one client.
create unique index portal_access_live_email on public.portal_access (email) where revoked_at is null;
create index portal_access_org_idx on public.portal_access (tenant_id, organisation_id);
comment on table public.portal_access is
  'Client contacts who may sign in to the client portal. Revoked, never deleted.';
select app.apply_spine_rules('public.portal_access', 'admin');

-- Access is given once and taken away once: no edits, no deletes.
create function app.guard_portal_access()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'portal access is revoked, not deleted' using errcode = 'P0001';
  end if;
  if new.organisation_id is distinct from old.organisation_id
     or new.contact_id is distinct from old.contact_id
     or new.email is distinct from old.email
     or new.created_by is distinct from old.created_by
     or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at)
     or (old.account_ready_at is not null and new.account_ready_at is distinct from old.account_ready_at) then
    raise exception 'portal access can only be revoked or marked ready' using errcode = 'P0001';
  end if;
  if new.revoked_at is not null and old.revoked_at is null then
    new.revoked_by := coalesce(auth.uid(), new.revoked_by);
  end if;
  return new;
end
$$;
revoke all on function app.guard_portal_access() from public, anon, authenticated;
create trigger guard_portal_access before update or delete on public.portal_access
  for each row execute function app.guard_portal_access();

-- The email and organisation always come from the contact, so the access can't point elsewhere.
create function app.fill_portal_access()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c record;
begin
  select organisation_id, lower(trim(email)) as email into c
    from public.contact where tenant_id = new.tenant_id and id = new.contact_id;
  if c.organisation_id is null then
    raise exception 'the contact must belong to a client organisation' using errcode = '23514';
  end if;
  if c.email is null or c.email = '' then
    raise exception 'the contact needs an email address' using errcode = '23514';
  end if;
  new.organisation_id := c.organisation_id;
  new.email := c.email;
  new.revoked_at := null;
  new.revoked_by := null;
  new.account_ready_at := null;
  return new;
end
$$;
revoke all on function app.fill_portal_access() from public, anon, authenticated;
create trigger fill_portal_access before insert on public.portal_access
  for each row execute function app.fill_portal_access();

-- 2. Stage gate sign-offs by the client. Append-only; written only by the portal functions.
create table public.gate_signoff (
  id uuid primary key default gen_random_uuid(),
  -- Order of events, even within one transaction (created_at is the transaction time).
  seq bigint generated always as identity,
  tenant_id uuid not null references public.tenant (id),
  engagement_id uuid not null,
  stage_id uuid not null,
  portal_access_id uuid not null,
  kind text not null check (kind in ('sign', 'withdraw')),
  signed_name text not null check (char_length(signed_name) between 1 and 120),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, engagement_id) references public.engagement (tenant_id, id) on delete cascade,
  foreign key (tenant_id, stage_id) references public.framework_stage (tenant_id, id) on delete cascade,
  foreign key (tenant_id, portal_access_id) references public.portal_access (tenant_id, id)
);
create index gate_signoff_engagement_idx on public.gate_signoff (tenant_id, engagement_id, stage_id, created_at);
comment on table public.gate_signoff is 'Client sign-off (and withdrawal) of a stage gate, from the portal.';
select app.apply_spine_rules('public.gate_signoff', 'append_only');
-- Staff read it (tenant rule above). Nobody inserts directly: only the portal functions do.
revoke insert on public.gate_signoff from authenticated;

-- 3. The signed-in client's live access, or nothing. Two-factor sign-in is required, and the
--    email is the confirmed one on their sign-in (from auth.users, not from the token).
create function app.portal_grant()
returns table (id uuid, tenant_id uuid, organisation_id uuid, contact_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.tenant_id, a.organisation_id, a.contact_id
  from public.portal_access a
  join auth.users u on u.id = auth.uid()
  where auth.jwt() ->> 'aal' = 'aal2'
    and a.revoked_at is null
    and u.email_confirmed_at is not null
    and a.email = lower(u.email)
  limit 1
$$;
revoke all on function app.portal_grant() from public, anon, authenticated;

-- 4. Everything the portal shows, for the signed-in client only.
create function public.portal_view()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g record;
  engs uuid[];
begin
  select * into g from app.portal_grant();
  if g.id is null then
    return null;
  end if;
  select coalesce(array_agg(e.id), '{}') into engs
    from public.engagement e
    where e.tenant_id = g.tenant_id and e.organisation_id = g.organisation_id
      and e.archived_at is null and e.status in ('proposed', 'active', 'on_hold', 'closed');

  return jsonb_build_object(
    'organisation', (select jsonb_build_object('name', o.name)
                       from public.organisation o where o.tenant_id = g.tenant_id and o.id = g.organisation_id),
    'first_name', (select c.first_name from public.contact c where c.tenant_id = g.tenant_id and c.id = g.contact_id),
    'framework', (select jsonb_build_object('name', s.name, 'credits_per_hour', s.credits_per_hour,
                                            'low_balance_percent', s.low_balance_percent)
                    from public.framework_setting s where s.tenant_id = g.tenant_id),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'name', s.name)
                                         order by s.position)
                          from public.framework_stage s where s.tenant_id = g.tenant_id), '[]'),
    'gate_items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'stage_id', i.stage_id))
                              from public.framework_gate_item i where i.tenant_id = g.tenant_id), '[]'),
    'engagements', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'ref', e.ref, 'title', e.title,
                                'status', e.status, 'billing_mode', e.billing_mode) order by e.ref)
                               from public.engagement e where e.tenant_id = g.tenant_id and e.id = any (engs)), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'engagement_id', t.engagement_id,
                          'stage_id', t.stage_id, 'name', t.name, 'duration_days', t.duration_days,
                          'percent_complete', t.percent_complete, 'credits', t.credits,
                          'completed_on', t.completed_on))
                         from public.programme_task t where t.tenant_id = g.tenant_id and t.engagement_id = any (engs)), '[]'),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', k.engagement_id, 'gate_item_id', k.gate_item_id))
                          from public.engagement_gate_check k
                          where k.tenant_id = g.tenant_id and k.engagement_id = any (engs) and k.gate_item_id is not null), '[]'),
    'time', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', x.engagement_id, 'task_id', x.task_id,
                         'work_date', x.work_date, 'minutes', x.minutes, 'billable', x.billable))
                        from public.time_entry x where x.tenant_id = g.tenant_id and x.engagement_id = any (engs)), '[]'),
    'ledger', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'credits', l.credits,
                           'occurred_on', l.occurred_on, 'expires_on', l.expires_on) order by l.occurred_on, l.created_at)
                          from public.credit_ledger l
                          where l.tenant_id = g.tenant_id and l.organisation_id = g.organisation_id), '[]'),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'held_on', d.held_on,
                             'answers', coalesce((select jsonb_agg(jsonb_build_object('category', a.category, 'score', a.score))
                                                    from public.discovery_answer a
                                                    where a.tenant_id = g.tenant_id and a.session_id = d.id), '[]'))
                             order by d.held_on desc, d.created_at desc)
                            from public.discovery_session d
                            where d.tenant_id = g.tenant_id and d.organisation_id = g.organisation_id), '[]'),
    'processes', coalesce((select jsonb_agg(jsonb_build_object('hours_per_month', p.hours_per_month,
                              'cost_per_hour_gbp', p.cost_per_hour_gbp, 'waste_percent', p.waste_percent))
                             from public.client_process p
                             where p.tenant_id = g.tenant_id and p.organisation_id = g.organisation_id), '[]'),
    'compliance', coalesce((select jsonb_agg(jsonb_build_object('rag', c.rag))
                              from public.client_compliance_item c
                              where c.tenant_id = g.tenant_id and c.organisation_id = g.organisation_id), '[]'),
    'trials', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title,
                           'hours_saved_month', r.hours_saved_month, 'gbp_saved_month', r.gbp_saved_month)
                           order by r.measured_on)
                          from public.trial_result r
                          where r.tenant_id = g.tenant_id and r.organisation_id = g.organisation_id
                            and r.decision = 'embed'), '[]'),
    'signoffs', coalesce((select jsonb_agg(jsonb_build_object('engagement_id', s.engagement_id, 'stage_id', s.stage_id,
                             'kind', s.kind, 'signed_name', s.signed_name, 'created_at', s.created_at)
                             order by s.seq)
                            from public.gate_signoff s where s.tenant_id = g.tenant_id and s.engagement_id = any (engs)), '[]')
  );
end
$$;
revoke all on function public.portal_view() from public, anon, authenticated;
grant execute on function public.portal_view() to authenticated;

-- Whether this stage's gate is signed off now (the latest event wins).
create function app.gate_signed(p_tenant uuid, p_engagement uuid, p_stage uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select s.kind = 'sign' from public.gate_signoff s
                   where s.tenant_id = p_tenant and s.engagement_id = p_engagement and s.stage_id = p_stage
                   order by s.seq desc limit 1), false)
$$;
revoke all on function app.gate_signed(uuid, uuid, uuid) from public, anon, authenticated;

-- 5. Sign off a stage gate: only the client's own engagement, and only once every checklist item
--    of that stage is ticked.
create function public.portal_sign_gate(p_engagement uuid, p_stage uuid, p_name text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g record;
  open_items integer;
  all_items integer;
begin
  select * into g from app.portal_grant();
  if g.id is null then
    raise exception 'not signed in to the portal' using errcode = '42501';
  end if;
  if not exists (select 1 from public.engagement e
                 where e.tenant_id = g.tenant_id and e.id = p_engagement
                   and e.organisation_id = g.organisation_id and e.archived_at is null) then
    raise exception 'not your engagement' using errcode = '42501';
  end if;
  select count(*), count(*) filter (where not exists (
           select 1 from public.engagement_gate_check k
           where k.tenant_id = g.tenant_id and k.engagement_id = p_engagement and k.gate_item_id = i.id))
    into all_items, open_items
    from public.framework_gate_item i
    where i.tenant_id = g.tenant_id and i.stage_id = p_stage;
  if all_items = 0 or open_items > 0 then
    raise exception 'this stage is not ready for sign-off' using errcode = '23514';
  end if;
  if app.gate_signed(g.tenant_id, p_engagement, p_stage) then
    raise exception 'already signed off' using errcode = '23505';
  end if;
  perform set_config('app.source', 'portal', true);
  insert into public.gate_signoff (tenant_id, engagement_id, stage_id, portal_access_id, kind, signed_name, note)
  values (g.tenant_id, p_engagement, p_stage, g.id, 'sign', trim(p_name), nullif(trim(p_note), ''));
end
$$;
revoke all on function public.portal_sign_gate(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.portal_sign_gate(uuid, uuid, text, text) to authenticated;

create function public.portal_withdraw_gate(p_engagement uuid, p_stage uuid, p_name text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g record;
begin
  select * into g from app.portal_grant();
  if g.id is null then
    raise exception 'not signed in to the portal' using errcode = '42501';
  end if;
  if not exists (select 1 from public.engagement e
                 where e.tenant_id = g.tenant_id and e.id = p_engagement and e.organisation_id = g.organisation_id) then
    raise exception 'not your engagement' using errcode = '42501';
  end if;
  if not app.gate_signed(g.tenant_id, p_engagement, p_stage) then
    raise exception 'not signed off' using errcode = '23514';
  end if;
  perform set_config('app.source', 'portal', true);
  insert into public.gate_signoff (tenant_id, engagement_id, stage_id, portal_access_id, kind, signed_name, note)
  values (g.tenant_id, p_engagement, p_stage, g.id, 'withdraw', trim(p_name), nullif(trim(p_note), ''));
end
$$;
revoke all on function public.portal_withdraw_gate(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.portal_withdraw_gate(uuid, uuid, text, text) to authenticated;

-- Whether the signed-in person has portal access (for sending them to the right home page).
create function public.portal_me()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from app.portal_grant())
$$;
revoke all on function public.portal_me() from public, anon, authenticated;
grant execute on function public.portal_me() to authenticated;

-- 6. Creating the client's sign-in: the database asks the portal-invite Edge Function, with a
--    shared secret kept in Vault. Until the function's address is set, access waits (the CRM says so).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'portal_invite_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'portal_invite_secret',
      'Shared secret between the portal_access trigger and the portal-invite Edge Function');
  end if;
end
$$;

create function app.request_portal_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fn_url text;
  fn_secret text;
begin
  select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'portal_invite_url';
  select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'portal_invite_secret';
  if fn_url is null or fn_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := fn_url,
    body := jsonb_build_object('portal_access_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-portal-secret', fn_secret),
    timeout_milliseconds := 10000
  );
  return null;
end
$$;
revoke all on function app.request_portal_account() from public, anon, authenticated;
create trigger zz_request_portal_account after insert on public.portal_access
  for each row execute function app.request_portal_account();

create function public.check_portal_invite_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'portal_invite_secret'),
    false)
$$;
revoke all on function public.check_portal_invite_secret(text) from public, anon, authenticated;
grant execute on function public.check_portal_invite_secret(text) to service_role;
