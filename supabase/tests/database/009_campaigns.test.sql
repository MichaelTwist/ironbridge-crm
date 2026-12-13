-- Campaign and tracked email tests (run with: supabase test db). Rolled back at the end. Fictional data only.
begin;
select plan(34);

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
insert into public.contact (id, tenant_id, organisation_id, first_name, last_name) values
  ('a3000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ann', 'Able');
delete from app.enquiry_inbox;
insert into app.enquiry_inbox (tenant_id) values ('a0000000-0000-4000-8000-000000000000');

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

-- More contacts in tenant A, one per reason to leave someone out.
reset role;
insert into public.contact (id, tenant_id, first_name, last_name, email, lawful_basis, do_not_contact, archived_at) values
  ('a3000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000', 'Ben', 'Consent', 'ben@example.com', 'consent', false, null),
  ('a3000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000', 'Cara', 'Nocontact', 'cara@example.com', 'legitimate_interests', true, null),
  ('a3000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000000', 'Dev', 'Noemail', null, 'legitimate_interests', false, null),
  ('a3000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000000', 'Eve', 'Archived', 'eve@example.com', 'legitimate_interests', false, now()),
  ('a3000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000000', 'Fay', 'Duplicate', 'BEN@example.com', 'legitimate_interests', false, null);
update public.contact set email = 'ann@example.com' where id = 'a3000000-0000-4000-8000-000000000001';

-- 1. A member builds a list and a draft; a viewer can't; another tenant sees nothing.
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
insert into public.mailing_list (id, tenant_id, name) values
  ('a6000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'Newsletter');
insert into public.mailing_list_member (tenant_id, list_id, contact_id)
  select 'a0000000-0000-4000-8000-000000000000', 'a6000000-0000-4000-8000-000000000001', id
  from public.contact where tenant_id = 'a0000000-0000-4000-8000-000000000000';
insert into public.campaign (id, tenant_id, name, subject, body, list_id) values
  ('a7000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000', 'January', 'Hello {{first_name}}', 'Body', 'a6000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.mailing_list_member), 6, 'a member adds contacts to a list');
select throws_ok($$insert into public.campaign (tenant_id, name, subject, body, status) values
  ('a0000000-0000-4000-8000-000000000000', 'X', 'S', 'B', 'sent')$$, '42501', null, 'a new campaign must start as a draft');
select is((select array_agg(coalesce(blocked, 'ok') order by last_name) from public.campaign_audience('a6000000-0000-4000-8000-000000000001')),
  array['ok', 'archived', 'ok', 'ok', 'do_not_contact', 'no_email'], 'the audience shows who is left out and why');
select is((select count(*)::int from public.campaign_audience('a6000000-0000-4000-8000-000000000001', true) where blocked is null),
  1, 'consent-only leaves out anyone without consent');

reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.mailing_list (tenant_id, name) values ('a0000000-0000-4000-8000-000000000000', 'V')$$,
  '42501', null, 'a viewer cannot create a list');
select throws_ok($$select public.queue_campaign('a7000000-0000-4000-8000-000000000001')$$, '42501', null, 'a viewer cannot send');

reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.campaign), 0, 'another tenant sees no campaigns');
select throws_ok($$select public.queue_campaign('a7000000-0000-4000-8000-000000000001')$$, 'P0002', null, 'another tenant cannot send it');

-- 2. Nothing sends until an admin switches sending on.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$select public.queue_campaign('a7000000-0000-4000-8000-000000000001')$$, '55000', null, 'sending must be set up first');
select throws_ok($$insert into public.email_setting (tenant_id, from_email) values ('a0000000-0000-4000-8000-000000000000', 'hello@example.com')$$,
  '42501', null, 'only an admin changes email settings');
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$insert into public.email_setting (tenant_id, sending_on) values ('a0000000-0000-4000-8000-000000000000', true)$$,
  '23514', null, 'sending can''t be switched on without sender, reply domain, forwarding address and footer');
insert into public.email_setting (tenant_id, from_email, reply_domain, forward_replies_to, footer_text, sending_on)
values ('a0000000-0000-4000-8000-000000000000', 'hello@example.com', 'reply.example.com', 'inbox@example.com', 'Example Ltd', true);

-- 3. Sending queues only people who may be emailed, once per address, and freezes the campaign.
reset role;
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select is(public.queue_campaign('a7000000-0000-4000-8000-000000000001'), 2, 'two people are queued (Ann, and Ben once for two contacts sharing an address)');
select is((select status from public.campaign where id = 'a7000000-0000-4000-8000-000000000001'), 'sending', 'the campaign is sending');
select throws_ok($$update public.campaign set subject = 'Changed' where id = 'a7000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'a sent campaign can''t be changed');
select throws_ok($$select public.queue_campaign('a7000000-0000-4000-8000-000000000001')$$, '55000', null, 'a campaign is sent once');
select throws_ok($$update public.campaign_message set status = 'delivered'$$, '42501', null, 'users can''t change the send log');
select throws_ok($$insert into public.email_event (tenant_id, message_id, campaign_id, contact_id, kind)
  select tenant_id, id, campaign_id, contact_id, 'opened' from public.campaign_message limit 1$$, '42501', null, 'users can''t write events');
select throws_ok($$select * from public.claim_campaign_messages(10)$$, '42501', null, 'users can''t claim the queue');

-- 4. The Edge Function claims and records sends; the campaign finishes.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select count(*)::int from public.claim_campaign_messages(10)), 2, 'the queue is claimed with everything needed to write the email');
select is((select count(*)::int from public.claim_campaign_messages(10)), 0, 'claimed messages aren''t handed out twice');
select public.record_campaign_sends((select jsonb_agg(jsonb_build_object('id', id, 'provider_id', 'prov-' || email, 'error', null))
  from public.campaign_message));
select is((select status from public.campaign where id = 'a7000000-0000-4000-8000-000000000001'), 'sent', 'the campaign is sent once nothing is waiting');

-- 5. Webhook events: counted once, bounces and complaints protect the contact.
select ok(public.record_email_event('evt1', 'opened', 'prov-ann@example.com', now(), null, null), 'an open is recorded');
select ok(not public.record_email_event('evt1', 'opened', 'prov-ann@example.com', now(), null, null), 'a retried webhook is ignored');
select public.record_email_event('evt2', 'clicked', 'prov-ann@example.com', now(), 'https://example.com/offer', null);
select public.record_email_event('evt3', 'bounced', 'prov-ben@example.com', now(), null, 'Permanent');
select ok(not public.record_email_event('evt4', 'opened', 'not-a-campaign-email', now(), null, null), 'other emails are ignored');
reset role;
select is((select open_count || '/' || click_count from public.campaign_message where email = 'ann@example.com'), '1/1', 'opens and clicks are counted');
select isnt((select email_bounced_at from public.contact where id = 'a3000000-0000-4000-8000-000000000002'), null, 'a hard bounce marks the address');

-- 6. Replies are kept against the contact.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select contact_name from public.record_email_reply((select token from public.campaign_message where email = 'ann@example.com'),
  'rcv1', 'Ann <ann@example.com>', 'Re: Hello Ann', 'Yes please', now())), 'Ann Able', 'a reply is kept and its forwarding details returned');
reset role;
select isnt((select replied_at from public.campaign_message where email = 'ann@example.com'), null, 'the message shows it was replied to');

-- 7. Unsubscribe works without signing in and protects the contact; only an admin can undo it.
select set_config('test.token', (select token from public.campaign_message where email = 'ann@example.com'), true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select ok(public.unsubscribe_email(current_setting('test.token')), 'the link unsubscribes');
select ok(not public.unsubscribe_email(repeat('0', 48)), 'an unknown token does nothing');
select throws_ok($$select * from public.campaign_message$$, '42501', null, 'anonymous visitors read nothing');
reset role;
select isnt((select email_opt_out_at from public.contact where id = 'a3000000-0000-4000-8000-000000000001'), null, 'the contact is opted out');
select pg_temp.sign_in('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000000');
select throws_ok($$update public.contact set email_opt_out_at = null where id = 'a3000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'a member can''t clear an unsubscribe');
reset role;
select pg_temp.sign_in('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000000');
select is((select count(*)::int from public.email_event), 0, 'another tenant sees no email events');

select * from finish();
rollback;
