-- Sri Palaniyandavar Xerox: database for the admin page.
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again; it only creates what is missing and resets the rules.
--
-- Who can do what:
--   • Anyone visiting the website can READ notices and holidays (that's what the site shows).
--   • Only signed-in staff whose account is in the `admins` list can add, change or delete them.

-- ---------- Staff allowed into /admin ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- True when the signed-in user is on the staff list.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "staff can see the staff list" on public.admins;
create policy "staff can see the staff list" on public.admins
  for select to authenticated using (public.is_admin());

-- ---------- Notices: the strip at the top of the website ----------
create table if not exists public.notices (
  id bigint generated always as identity primary key,
  text_ta text not null default '',
  text_en text not null default '',
  level text not null default 'info' check (level in ('info', 'warning', 'urgent')),
  branch text not null default 'all' check (branch in ('all', 'main', 'thoppampatti')),
  starts_on date not null default current_date,
  ends_on date not null,
  created_at timestamptz not null default now(),
  constraint notice_has_text check (length(text_ta) > 0 or length(text_en) > 0),
  constraint notice_dates check (ends_on >= starts_on)
);
alter table public.notices enable row level security;

drop policy if exists "everyone reads notices" on public.notices;
create policy "everyone reads notices" on public.notices
  for select to anon, authenticated using (true);
drop policy if exists "staff manage notices" on public.notices;
create policy "staff manage notices" on public.notices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Holidays: days the shop is closed ----------
create table if not exists public.holidays (
  id bigint generated always as identity primary key,
  day date not null,
  branch text not null default 'all' check (branch in ('all', 'main', 'thoppampatti')),
  reason_ta text not null default '',
  reason_en text not null default '',
  created_at timestamptz not null default now(),
  unique (day, branch)
);
alter table public.holidays enable row level security;

drop policy if exists "everyone reads holidays" on public.holidays;
create policy "everyone reads holidays" on public.holidays
  for select to anon, authenticated using (true);
drop policy if exists "staff manage holidays" on public.holidays;
create policy "staff manage holidays" on public.holidays
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Table permissions ----------
-- Newer Supabase projects don't give the website access to new tables on
-- their own. These lines open the doors; the row-level security policies
-- above still decide what each person may actually read or change.
grant usage on schema public to anon, authenticated;
grant select on public.notices, public.holidays to anon, authenticated;
grant insert, update, delete on public.notices, public.holidays to authenticated;
grant select on public.admins to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Add yourself as staff ----------
-- 1. Supabase → Authentication → Users → "Add user" → your email + a strong password.
-- 2. Then run this line with that email:
--      insert into public.admins (user_id, name)
--      select id, 'Owner' from auth.users where email = 'your-email@example.com'
--      on conflict do nothing;
