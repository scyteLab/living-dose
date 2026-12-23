-- =====================================================================
-- Living Dose v0.56: MY READINGS. Run once in Supabase → SQL Editor. Safe to run again.
-- Readings members take anywhere (a pharmacy, a home machine, a clinic) and enter in
-- "Understand my numbers", so the app can compare them over time. Private to each member.
-- (Check-ins, health checks and screening results are already stored in their own tables.)
-- =====================================================================
create table if not exists public.health_readings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('bp', 'sugar', 'bmi', 'waist', 'weight', 'pulse')),
  value1     numeric not null check (value1 > 0 and value1 < 1000),
  value2     numeric check (value2 > 0 and value2 < 1000),   -- bottom number, height, …
  context    text check (context in ('fasting', 'random', 'afterMeal', 'male', 'female')),
  symptoms   text[] not null default '{}' check (cardinality(symptoms) <= 8),
  note       text check (char_length(note) <= 200),
  taken_at   timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists health_readings_user_idx on public.health_readings (user_id, kind, taken_at desc);
alter table public.health_readings enable row level security;

drop policy if exists "Readings: own read" on public.health_readings;
drop policy if exists "Readings: own add" on public.health_readings;
drop policy if exists "Readings: own delete" on public.health_readings;
create policy "Readings: own read" on public.health_readings for select using (auth.uid() = user_id);
create policy "Readings: own add" on public.health_readings for insert with check (auth.uid() = user_id and taken_at <= now() + interval '5 minutes');
create policy "Readings: own delete" on public.health_readings for delete using (auth.uid() = user_id);
grant select, insert, delete on public.health_readings to authenticated;
