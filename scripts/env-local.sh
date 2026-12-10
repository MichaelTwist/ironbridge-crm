#!/bin/sh
# Writes .env.local with the local Supabase URL and publishable (public) key, and a fresh
# random local key for the sign-in limits (SIGN_IN_RATE_KEY; copied from Project Vystra). Run after `supabase start`.
# Never copies Supabase's secret or service-role keys.
set -eu
status=$(supabase status -o env) || { echo "Is Supabase running? Try: supabase start" >&2; exit 1; }
printf '%s\n' "$status" \
  | sed -n -e 's/^API_URL=/NEXT_PUBLIC_SUPABASE_URL=/p' -e 's/^PUBLISHABLE_KEY=/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=/p' \
  | tr -d '"' > .env.local
if [ "$(wc -l < .env.local)" -ne 2 ]; then
  echo "Couldn't read the local Supabase settings. Is Supabase running?" >&2
  exit 1
fi
# A random server-only key for the sign-in limits (copied from Project Vystra); new each time, local only.
rate_key=$(openssl rand -hex 32)
if [ "${#rate_key}" -ne 64 ]; then
  echo "Couldn't make a random key (is openssl installed?)." >&2
  exit 1
fi
printf 'SIGN_IN_RATE_KEY=%s\n' "$rate_key" >> .env.local
# Store the matching server-token hash in the local database (copied from Project Vystra): without it every sign-in
# says "busy". Re-run this after `supabase db reset`. Local container only.
project_id=$(sed -n 's/.*"project_id"[^"]*"\([^"]*\)".*/\1/p' supabase/config.jsonc | head -1)
token=$(printf '%s' 'sign-in-rpc-token' | openssl dgst -sha256 -hmac "$rate_key" -r | cut -d' ' -f1)
token_hash=$(printf '%s' "$token" | openssl dgst -sha256 -r | cut -d' ' -f1)
docker exec "supabase_db_${project_id:-ironbridge-crm}" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c \
  "insert into app.sign_in_secret (token_sha256) values ('$token_hash') on conflict (only_row) do update set token_sha256 = excluded.token_sha256" \
  || { echo "Couldn't store the sign-in limits secret in the local database. Is Supabase running?" >&2; exit 1; }
echo "Wrote .env.local (local Supabase URL, publishable key and a local sign-in limits key) and stored its token hash in the local database. Re-run after \`supabase db reset\`."
