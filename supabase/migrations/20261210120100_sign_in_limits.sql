-- Copied from Project Vystra (PR 30): sign-in attempt limits, per email or user
-- and per client IP, enforced server-side. Every sign-in goes through our server, so Supabase's own
-- per-IP limits see one address for everyone; these limits are ours.
--
-- Written exceptions (04 §3), with Michael's written OK:
--   1. app.sign_in_attempt and app.sign_in_secret are pre-tenant tables with no tenant_id. They are
--      in the private `app` schema (not exposed by the Data API), RLS is on with no policies, and
--      anon and authenticated have no grants.
--   2. anon may run public.sign_in_throttle (sign-in happens before a session). It is security
--      definer with a fixed search_path. It takes only HMAC keys (64 hex characters, made by the
--      web server with SIGN_IN_RATE_KEY), so the database never sees an email, IP or user id here.
--
-- Only our web server can use it (PR 30 reviews): every call carries a token derived from
-- SIGN_IN_RATE_KEY. The database keeps only the token's SHA-256 (app.sign_in_secret, one row).
-- With no row, every call is refused, everywhere (fails closed; no marker to remember). The row is
-- written by `pnpm env:local` locally, by the e2e global setup in tests, and at hosted set-up.
--
-- Each attempt is counted when it is checked ('attempt': check and record in one locked step), so
-- guesses sent at the same moment still count one at a time.
--
-- Limits (v1): send 5 per email and 20 per IP in 15 minutes; a wrong email code 5 per email and
-- 30 per IP; a wrong link 30 per IP; a wrong authenticator code 5 per user (locked 15 minutes,
-- doubling for each further lock within 24 hours, capped at 24 hours) and 30 tries per IP. Once a
-- limit is reached within 15 minutes, the lock runs 15 minutes from the last counted try. A success
-- clears the email or user count for that step and takes back its own try from each IP count, so
-- successful sign-ins don't use up an office's shared allowance. Sends always count. Rows older
-- than 48 hours are pruned as the function runs.

create table app.sign_in_attempt (
  key text not null,
  kind text not null,
  at timestamptz not null default now(),
  -- true for every counted try (a success's try is removed again by 'ok'); kept for the tests'
  -- 'fail' outcome.
  failed boolean not null
);
create index sign_in_attempt_key_at on app.sign_in_attempt (key, at);
create index sign_in_attempt_at on app.sign_in_attempt (at);
alter table app.sign_in_attempt enable row level security;
revoke all on app.sign_in_attempt from public, anon, authenticated;

create table app.sign_in_secret (
  only_row boolean primary key default true check (only_row),
  token_sha256 text not null check (token_sha256 ~ '^[0-9a-f]{64}$')
);
alter table app.sign_in_secret enable row level security;
revoke all on app.sign_in_secret from public, anon, authenticated;

create function public.sign_in_throttle(p_token text, p_kind text, p_keys text[], p_outcome text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i int;
  v_retry numeric := 0;
  v_n int;
  v_until timestamptz;
  v_limit int;
  v_locks int;
  v_lock_at timestamptz;
  v_len interval;
  v_hash text;
  v_len_from timestamptz;
begin
  -- Only our server: the token's hash must match the stored one; with no stored secret every
  -- call is refused, everywhere (fails closed).
  select s.token_sha256 into v_hash from app.sign_in_secret s;
  if v_hash is null then
    raise exception 'sign-in limits are not configured' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) > 128
     or encode(sha256(convert_to(p_token, 'UTF8')), 'hex') <> v_hash then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_kind is null or p_kind not in ('send', 'code', 'link', 'totp') then
    raise exception 'bad kind' using errcode = '22023';
  end if;
  if p_outcome is null or p_outcome not in ('check', 'attempt', 'fail', 'ok') then
    raise exception 'bad outcome' using errcode = '22023';
  end if;
  if p_keys is null or coalesce(cardinality(p_keys), 0) not between 1 and 3
     or exists (select 1 from unnest(p_keys) k where k is null or k !~ '^[0-9a-f]{64}$') then
    raise exception 'bad keys' using errcode = '22023';
  end if;

  delete from app.sign_in_attempt where ctid in (
    select ctid from app.sign_in_attempt where at < now() - interval '48 hours'
     limit 1000 for update skip locked);
  for i in 1 .. cardinality(p_keys) loop
    perform pg_advisory_xact_lock(hashtextextended(p_kind || p_keys[i], 0));
  end loop;

  if p_outcome = 'ok' and p_kind = 'send' then
    -- Sends always count: nothing clears them (a database rule, not only an app convention).
    raise exception 'sends are never cleared' using errcode = '22023';
  end if;
  if p_outcome = 'ok' then
    -- The email or user count is cleared; each IP key gets back the one try this success used.
    if p_kind <> 'link' then
      delete from app.sign_in_attempt where key = p_keys[1] and kind = p_kind;
    end if;
    for i in (case when p_kind = 'link' then 1 else 2 end) .. cardinality(p_keys) loop
      delete from app.sign_in_attempt where ctid = (
        select ctid from app.sign_in_attempt
         where key = p_keys[i] and kind = p_kind order by at desc limit 1);
    end loop;
    return jsonb_build_object('allowed', true, 'retryAfterSeconds', 0);
  end if;
  if p_outcome = 'fail' then
    insert into app.sign_in_attempt (key, kind, failed) select k, p_kind, true from unnest(p_keys) k;
  end if;

  for i in 1 .. cardinality(p_keys) loop
    v_until := null;
    if i = 1 and p_kind = 'totp' then
      select count(*) into v_n from app.sign_in_attempt
       where key = p_keys[1] and kind = p_kind and failed and at > now() - interval '24 hours';
      if v_n >= 5 then
        v_locks := v_n / 5;
        select at into v_lock_at from app.sign_in_attempt
         where key = p_keys[1] and kind = p_kind and failed and at > now() - interval '24 hours'
         order by at offset v_locks * 5 - 1 limit 1;
        v_len := least(interval '15 minutes' * power(2, least(v_locks - 1, 7)), interval '24 hours');
        v_until := v_lock_at + v_len;
      end if;
    else
      v_limit := case when i = 1 and p_kind <> 'link' then 5 when p_kind = 'send' then 20 else 30 end;
      -- A true lock: if the last v_limit counted tries fall within 15 minutes of each other, the
      -- key is locked until 15 minutes after the last of them (a refused try isn't counted, so
      -- the last v_limit tries are the ones that set the lock).
      select count(*), max(at), min(at) into v_n, v_lock_at, v_len_from from (
        select at from app.sign_in_attempt
         where key = p_keys[i] and kind = p_kind and failed and at > now() - interval '30 minutes'
         order by at desc limit v_limit) last_tries;
      if v_n >= v_limit and v_lock_at - v_len_from <= interval '15 minutes' then
        v_until := v_lock_at + interval '15 minutes';
      end if;
    end if;
    if v_until is not null and v_until > now() then
      v_retry := greatest(v_retry, ceil(extract(epoch from v_until - now())));
    end if;
  end loop;

  -- 'attempt': counted now, in the same locked step, only when allowed (a refused attempt isn't
  -- recorded, so it doesn't extend the lock).
  if p_outcome = 'attempt' and v_retry = 0 then
    insert into app.sign_in_attempt (key, kind, failed) select k, p_kind, true from unnest(p_keys) k;
  end if;
  return jsonb_build_object('allowed', v_retry = 0, 'retryAfterSeconds', v_retry::int);
end
$$;
revoke all on function public.sign_in_throttle(text, text, text[], text) from public;
grant execute on function public.sign_in_throttle(text, text, text[], text) to anon, authenticated;
