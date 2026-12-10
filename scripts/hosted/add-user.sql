-- Gives an existing sign-in (created under Authentication → Users → Add user) access to the CRM
-- with a role. Run in the Supabase SQL editor. Change the three values on the next lines first.
-- The person must sign out and in again for the change to reach their session.
with input as (
  select 'name@ironbridge.example'::text as email,   -- their sign-in email
         'Their Name'::text as display_name,
         'admin'::text as role                         -- admin, member or viewer
),
tenant as (select id from public.tenant where slug = 'ironbridge'),
u as (
  update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('tenant_id', (select id from tenant))
  where lower(email) = lower((select email from input))
  returning id, email
)
select id, email from u;

-- Then, in a second run (the first must have returned one row):
-- insert into public.app_user (id, tenant_id, display_name, email)
--   select u.id, t.id, 'Their Name', u.email from auth.users u, public.tenant t
--   where lower(u.email) = lower('name@ironbridge.example') and t.slug = 'ironbridge';
-- insert into public.role_assignment (tenant_id, kind, user_id, role, reason)
--   select t.id, 'grant', u.id, 'admin', 'Onboarding' from auth.users u, public.tenant t
--   where lower(u.email) = lower('name@ironbridge.example') and t.slug = 'ironbridge';
