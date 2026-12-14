-- Sales pipeline (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(10);

-- Fixtures: tenant A (admin, member, viewer) and tenant B (admin).
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.admin@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.member@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a.viewer@example.com', '{"tenant_id":"a0000000-0000-4000-8000-000000000000"}'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b.admin@example.com', '{"tenant_id":"b0000000-0000-4000-8000-000000000000"}');
insert into public.tenant (id, tenant_id, name, slug) values
  ('a0000000-0000-4000-8000-000000000000', 'a0000000-0000-4000-8000-000000000000', 'Tenant A', 'tenant-a'),
  ('b0000000-0000-4000-8000-000000000000', 'b0000000-0000-4000-8000-000000000000', 'Tenant B', 'tenant-b');
insert into public.app_user (id, tenant_id, display_name, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Admin', 'a.admin@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'A Member', 'a.member@example.com'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'A Viewer', 'a.viewer@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Admin', 'b.admin@example.com');
insert into public.role_assignment (id, tenant_id, kind, user_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000001', 'admin'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000002', 'member'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'grant', 'aaaaaaaa-0000-4000-8000-000000000003', 'viewer'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'grant', 'bbbbbbbb-0000-4000-8000-000000000001', 'admin');
insert into public.organisation (id, tenant_id, name) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'A Client Ltd'),
  ('b2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000', 'B Client Ltd');

create function pg_temp.sign_in(uid uuid, tenant uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal,
    'app_metadata', json_build_object('tenant_id', tenant))::text, true);
  set local role authenticated;
$$;
create function pg_temp.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function pg_temp.affected(text) to authenticated;


select ok((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.deal'::regclass),
  'deal has forced row-level security');

-- A member adds a deal and moves it on.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select lives_ok($$insert into public.deal (id, tenant_id, title, organisation_id, value_gbp)
  values ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'AI pilot',
    'a2000000-0000-4000-8000-000000000001', 4650)$$, 'a member adds a deal');
select is(pg_temp.affected($$update public.deal set stage = 'proposal' where id = 'a6000000-0000-4000-8000-000000000001'$$), 1,
  'a member moves a deal on');
select throws_ok($$update public.deal set stage = 'won' where id = 'a6000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a won deal needs a closed date');
select throws_ok($$insert into public.deal (tenant_id, title, organisation_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Sneaky', 'b2000000-0000-4000-8000-000000000001')$$,
  '23503', null, 'a deal cannot name another tenant''s company');

-- A viewer reads but can't add.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.deal), 1, 'a viewer sees the pipeline');
select throws_ok($$insert into public.deal (tenant_id, title, organisation_id)
  values ('a0000000-0000-4000-8000-000000000000', 'Nope', 'a2000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'a viewer cannot add a deal');

-- Another tenant sees nothing.
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.deal), 0, 'another tenant sees no deals');

-- CRM at "none" hides the pipeline.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
insert into public.module_access (tenant_id, user_id, module, level) values
  ('a0000000-0000-4000-8000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'crm', 'none');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.deal), 0, 'without CRM, the member sees no deals');
select is(pg_temp.affected($$update public.deal set title = 'x'$$), 0, 'without CRM, the member changes no deals');

select * from finish();
rollback;
