-- Morning digest plumbing (run with: supabase test db). Rolled back.
begin;
select plan(5);

select has_column('public', 'alert_setting', 'digest_email_on', 'alert settings can switch the digest email');
select col_default_is('public', 'alert_setting', 'digest_email_on', 'true', 'the digest email is on unless switched off');
select is((select count(*)::int from vault.secrets where name = 'morning_digest_secret'), 1, 'a shared secret is generated');
select is((select schedule from cron.job where jobname = 'morning-digest'), '0 6,7 * * 1-5', 'scheduled for 7am UK time on weekdays');

set local role authenticated;
select throws_ok($$select public.check_morning_digest_secret('guess')$$, '42501', null,
  'signed-in people cannot test the secret');

select * from finish();
rollback;
