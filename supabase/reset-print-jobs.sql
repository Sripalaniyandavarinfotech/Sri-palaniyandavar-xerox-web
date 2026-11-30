-- RESET PRINT DATA: deletes every print job (test jobs and real ones). This cannot be undone.
--
-- Keeps: prices, the UPI ID, notices, holidays and staff logins.
-- After it runs, the queue is empty, the earnings start at ₹0, and today's
-- tokens start again from A1.
--
-- How to run: Supabase → SQL Editor → New query → paste all of this → Run.
-- Then delete the uploaded files: Storage → print-files → tick the "jobs" folder → Delete.
-- (Supabase doesn't allow deleting stored files from SQL; the folder must be deleted there.)

-- 1. How many jobs will be deleted (shown before deleting).
select count(*) as jobs_to_delete,
       count(*) filter (where status in ('waiting', 'printing', 'ready')) as still_in_queue
from public.print_jobs;

-- 2. Delete them all.
delete from public.print_jobs;

-- 3. Check: should show 0.
select count(*) as jobs_left from public.print_jobs;
