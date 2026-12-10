-- Run ONCE in the Supabase SQL editor for ironbridge-crm (and again only to rotate the key).
-- It makes a new random sign-in limits key, stores only a hash of the token derived from it, and
-- shows you the key ONCE. Copy the key straight into Vercel as SIGN_IN_RATE_KEY (Sensitive) and
-- your password manager. Never paste it into a chat.
with k as (select encode(extensions.gen_random_bytes(32), 'hex') as key),
t as (select key, encode(extensions.hmac('sign-in-rpc-token', key, 'sha256'), 'hex') as token from k),
saved as (
  insert into app.sign_in_secret (token_sha256)
  select encode(extensions.digest(token, 'sha256'), 'hex') from t
  on conflict (only_row) do update set token_sha256 = excluded.token_sha256
  returning 1
)
select key as "SIGN_IN_RATE_KEY (copy into Vercel now)" from t, saved;
