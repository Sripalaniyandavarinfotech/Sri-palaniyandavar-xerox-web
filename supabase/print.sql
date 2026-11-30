-- Sri Palaniyandavar Xerox: QR printing (run AFTER schema.sql).
-- Supabase → SQL Editor → New query → paste all of this → Run. Safe to run again.
--
-- How it's protected:
--   • Customers (not signed in) can CREATE a print job and UPLOAD its one file
--     (a PDF made on the phone, or a Word .docx sent as it is),
--     only while the shop is open, at most 5 jobs an hour per phone number.
--   • Customers can NOT list or read jobs or files. They see their own job's
--     status only through job_status(id), using the job's long random id.
--   • Signed-in staff (the admins list) can see, print, update and delete everything.
--   • Files are deleted 2 hours after printing by the admin page's clean-up.

-- ---------- Settings (prices) ----------
create table if not exists public.shop_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.shop_settings enable row level security;
drop policy if exists "everyone reads settings" on public.shop_settings;
create policy "everyone reads settings" on public.shop_settings for select to anon, authenticated using (true);
drop policy if exists "staff manage settings" on public.shop_settings;
create policy "staff manage settings" on public.shop_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Prices in rupees, per sheet of paper (one side or both cost the same); null = told at the counter.
insert into public.shop_settings (key, value) values ('prices', '{
  "bw_a4": 3, "bw_legal": 5, "bw_a3": 10,
  "color_a4": null, "color_legal": null, "photo_4x6": null,
  "lam_a4": 40, "lam_legal": 50
}'::jsonb)
on conflict (key) do nothing;

-- ---------- Is the shop open right now? (Mon–Sat 10:00–20:00, not a holiday) ----------
create or replace function public.shop_is_open(p_branch text default 'main')
returns boolean language sql stable security definer set search_path = public as $$
  select extract(isodow from (now() at time zone 'Asia/Kolkata')) between 1 and 6
     and (now() at time zone 'Asia/Kolkata')::time >= time '10:00'
     and (now() at time zone 'Asia/Kolkata')::time <  time '20:00'
     and not exists (
       select 1 from public.holidays
       where day = (now() at time zone 'Asia/Kolkata')::date and branch in ('all', p_branch)
     );
$$;

-- ---------- Print jobs ----------
create table if not exists public.print_jobs (
  id uuid primary key,
  token text not null default '',
  branch text not null default 'main' check (branch in ('main', 'thoppampatti')),
  name text not null check (length(trim(name)) between 1 and 60),
  phone text not null check (phone ~ '^[0-9+ -]{10,15}$'),
  color boolean not null default false,
  paper text not null check (paper in ('a4', 'legal', 'a3', 'photo_4x6')),
  pages int not null check (pages between 1 and 200),
  copies int not null default 1 check (copies between 1 and 50),
  duplex boolean not null default false,
  layout text not null default 'fit',
  lamination int not null default 0 check (lamination between 0 and 200),
  note text not null default '' check (length(note) <= 300),
  price numeric(8,2),
  status text not null default 'waiting' check (status in ('waiting', 'printing', 'ready', 'collected', 'cancelled')),
  paid boolean not null default false,
  cancel_reason text not null default '',
  uploaded boolean not null default false,
  file_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  printed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.print_jobs enable row level security;

-- Word files (added later; safe on older installs too).
alter table public.print_jobs add column if not exists file_type text not null default 'pdf';
alter table public.print_jobs drop constraint if exists print_jobs_file_type_check;
alter table public.print_jobs add constraint print_jobs_file_type_check check (file_type in ('pdf', 'docx'));

-- UPI: the customer says they paid (staff check it in the shop's UPI app, then mark Paid).
alter table public.print_jobs add column if not exists paid_claim_at timestamptz;
alter table public.print_jobs add column if not exists paid_ref text not null default '';

-- Double-sided: blank back pages the print page added so each file starts on a
-- new sheet (they are in the file but not charged; staff must not remove them).
alter table public.print_jobs add column if not exists blank_pages int not null default 0;
alter table public.print_jobs drop constraint if exists print_jobs_blank_pages_check;
alter table public.print_jobs add constraint print_jobs_blank_pages_check check (blank_pages between 0 and 200);

-- Orders: files with their own settings are sent as separate jobs sharing one order id.
alter table public.print_jobs add column if not exists order_id uuid;
create index if not exists print_jobs_order_id on public.print_jobs (order_id);

-- Price from the shop's price list (never trusted from the phone).
-- Per sheet of paper × copies (double-sided: two pages share a sheet; blank back
-- pages count towards the sheets), plus lamination per sheet.
-- Null when a price isn't set (told at the counter).
drop function if exists public.print_price(boolean, text, int, int, int);
create or replace function public.print_price(p_color boolean, p_paper text, p_pages int, p_copies int, p_lamination int, p_duplex boolean default false, p_blank_pages int default 0)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare
  pr jsonb := coalesce((select value from public.shop_settings where key = 'prices'), '{}'::jsonb);
  rate numeric;
  lam numeric := 0;
begin
  rate := case
    when p_paper = 'photo_4x6' then (pr->>'photo_4x6')::numeric
    when p_color then (pr->>('color_' || p_paper))::numeric
    else (pr->>('bw_' || p_paper))::numeric
  end;
  if rate is null then return null; end if;
  if p_lamination > 0 then
    lam := (pr->>('lam_' || p_paper))::numeric;
    if lam is null then return null; end if;
  end if;
  return rate
    * (case when p_duplex then ceil((p_pages + coalesce(p_blank_pages, 0)) / 2.0) else p_pages end)
    * p_copies
    + coalesce(lam, 0) * p_lamination;
end $$;

-- Daily token: A1, A2, … resets each day (Indian date).
create or replace function public.print_jobs_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.color and new.paper = 'a3' then raise exception 'A3 is black & white only'; end if;
  if new.duplex and (new.color or new.paper = 'photo_4x6') then new.duplex := false; end if;
  if new.paper not in ('a4', 'legal') then new.lamination := 0; end if;
  new.price := public.print_price(new.color, new.paper, new.pages, new.copies, new.lamination, new.duplex, new.blank_pages);
  new.token := 'A' || (
    select count(*) + 1 from public.print_jobs
    where (created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
  );
  new.status := 'waiting';
  new.paid := false;
  new.paid_claim_at := null;
  new.paid_ref := '';
  new.uploaded := false;
  new.file_deleted := false;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists print_jobs_before_insert on public.print_jobs;
create trigger print_jobs_before_insert before insert on public.print_jobs
  for each row execute function public.print_jobs_before_insert();

-- Rate limit helper: jobs from this phone in the last hour.
create or replace function public.recent_jobs_for_phone(p_phone text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.print_jobs where phone = p_phone and created_at > now() - interval '1 hour';
$$;

drop policy if exists "customers create jobs while open" on public.print_jobs;
create policy "customers create jobs while open" on public.print_jobs
  for insert to anon, authenticated
  with check (public.shop_is_open(branch) and public.recent_jobs_for_phone(phone) < 5);
drop policy if exists "staff see jobs" on public.print_jobs;
create policy "staff see jobs" on public.print_jobs for select to authenticated using (public.is_admin());
drop policy if exists "staff update jobs" on public.print_jobs;
create policy "staff update jobs" on public.print_jobs for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "staff delete jobs" on public.print_jobs;
create policy "staff delete jobs" on public.print_jobs for delete to authenticated using (public.is_admin());

-- Customer's own status (by the long random job id only).
drop function if exists public.job_status(uuid);
create function public.job_status(p_id uuid)
returns table (token text, status text, price numeric, color boolean, paper text, pages int, copies int, duplex boolean, lamination int, cancel_reason text, created_at timestamptz, paid boolean, paid_claim_at timestamptz)
language sql stable security definer set search_path = public as $$
  select token, status, price, color, paper, pages, copies, duplex, lamination, cancel_reason, created_at, paid, paid_claim_at
  from public.print_jobs where id = p_id;
$$;

-- Customer says "I have paid" by UPI (with an optional reference). Only marks the
-- claim; staff confirm the money in the shop's UPI app and press "Paid".
create or replace function public.customer_says_paid(p_id uuid, p_ref text default '')
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.print_jobs
     set paid_claim_at = now(), paid_ref = left(coalesce(trim(p_ref), ''), 40), updated_at = now()
   where id = p_id and status <> 'cancelled' and not paid and price is not null
     and created_at > now() - interval '2 days';
  return found;
end $$;

-- Customer confirms the upload finished (only flips the flag if the file is really there).
create or replace function public.mark_uploaded(p_id uuid)
returns boolean language plpgsql security definer set search_path = public, storage as $$
begin
  update public.print_jobs set uploaded = true, updated_at = now()
  where id = p_id and uploaded = false and created_at > now() - interval '1 hour'
    and exists (select 1 from storage.objects where bucket_id = 'print-files' and name = 'jobs/' || p_id::text || '/print.' || print_jobs.file_type);
  return found;
end $$;

-- ---------- Private file store ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('print-files', 'print-files', false, 52428800,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = 52428800,
  allowed_mime_types = array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

-- Customers may upload exactly jobs/<their job id>/print.pdf (or print.docx for a
-- Word job), within 30 minutes of creating the job.
-- The check runs as a trusted function: customers can't read print_jobs themselves,
-- so a plain sub-query in the policy would refuse every upload.
create or replace function public.job_accepts_upload(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_name ~ '^jobs/[0-9a-f-]{36}/print\.(pdf|docx)$'
     and exists (
       select 1 from public.print_jobs j
       where j.id::text = split_part(p_name, '/', 2) and j.uploaded = false and j.created_at > now() - interval '30 minutes'
         and p_name = 'jobs/' || j.id::text || '/print.' || j.file_type
     );
$$;
grant execute on function public.job_accepts_upload(text) to anon, authenticated;

drop policy if exists "customers upload their job file" on storage.objects;
create policy "customers upload their job file" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'print-files' and public.job_accepts_upload(name));
drop policy if exists "staff read print files" on storage.objects;
create policy "staff read print files" on storage.objects
  for select to authenticated using (bucket_id = 'print-files' and public.is_admin());
drop policy if exists "staff delete print files" on storage.objects;
create policy "staff delete print files" on storage.objects
  for delete to authenticated using (bucket_id = 'print-files' and public.is_admin());

-- ---------- Permissions (newer projects need these spelled out) ----------
grant select on public.shop_settings to anon, authenticated;
grant insert, update, delete on public.shop_settings to authenticated;
grant insert on public.print_jobs to anon, authenticated;
grant select, update, delete on public.print_jobs to authenticated;
grant execute on function public.job_status(uuid) to anon, authenticated;
grant execute on function public.mark_uploaded(uuid) to anon, authenticated;
grant execute on function public.customer_says_paid(uuid, text) to anon, authenticated;
grant execute on function public.shop_is_open(text) to anon, authenticated;
grant execute on function public.recent_jobs_for_phone(text) to anon, authenticated;
grant execute on function public.print_price(boolean, text, int, int, int, boolean, int) to anon, authenticated;

-- Live updates for the admin print queue.
do $$ begin
  alter publication supabase_realtime add table public.print_jobs;
exception when duplicate_object then null; when undefined_object then null; end $$;
