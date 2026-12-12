-- Removes the sample data added by scripts/hosted/sample-data.sql (every id starting 5a3b1e).
-- Anything you added yourself is untouched, unless you linked it to a sample record: the script
-- stops with an error in that case, and nothing is removed. The audit trail keeps its history.
begin;
select set_config('app.source', 'system', true);
select set_config('app.reason', 'Removing sample data', true);
delete from public.programme_link where id::text like '5a3b1e%';
delete from public.programme_task where id::text like '5a3b1e%';
delete from public.note where id::text like '5a3b1e%';
delete from public.diary_entry where id::text like '5a3b1e%';
delete from public.enquiry where id::text like '5a3b1e%';
delete from public.engagement_contact where engagement_id::text like '5a3b1e%';
delete from public.engagement where id::text like '5a3b1e%';
delete from public.contact where id::text like '5a3b1e%';
delete from public.organisation where id::text like '5a3b1e%';
commit;
