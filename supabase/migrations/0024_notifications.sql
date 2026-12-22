-- =====================================================================
-- Living Dose v0.50: IN-APP NOTIFICATIONS. Run once in Supabase → SQL Editor. Safe to run again.
-- The inbox behind the bell in the app. Only the server writes notifications
-- (order updates, consultation reminders, follow-ups); members read their own
-- and mark them read.
-- =====================================================================

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (char_length(kind) <= 40),
  title      text not null check (char_length(title) <= 200),
  body       text not null default '' check (char_length(body) <= 1000),
  url        text not null default '/' check (url like '/%' and char_length(url) <= 300),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "Notifications: own read" on public.notifications;
create policy "Notifications: own read" on public.notifications for select using (auth.uid() = user_id);
-- No insert/update/delete policies: members change nothing directly (see the function below)

-- Mark some (p_ids) or all (null) of your notifications as read
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  update notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
