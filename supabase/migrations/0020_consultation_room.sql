-- v0.43: the consultation room.
-- Chat messages between a member and their professional, for chat consultations
-- (and alongside video and voice calls). Only the two people in the consultation
-- can read them. Messages can be sent from 10 minutes before the start until
-- 30 minutes after the end, and can't be changed or deleted afterwards.
-- Video and voice calls use Daily (see netlify/functions/call.mjs).
-- Safe to run more than once.

create table if not exists public.consultation_messages (
  id              bigint generated always as identity primary key,
  appointment_id  text not null references public.appointments (id) on delete cascade,
  sender_id       uuid not null default auth.uid(),
  sender_role     text not null check (sender_role in ('member', 'professional')),
  body            text not null check (char_length(body) between 1 and 2000),
  created_at      timestamptz not null default now()
);

create index if not exists consultation_messages_appt_idx on public.consultation_messages (appointment_id, created_at);

-- Who the signed-in person is in this consultation: 'member', 'professional' or null.
-- Runs with the owner's rights so it can look at the appointment either way.
create or replace function public.consultation_role(p_appointment_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when a.user_id = auth.uid() then 'member'
    when a.professional_id = public.my_professional_id() then 'professional'
  end
  from public.appointments a
  where a.id = p_appointment_id;
$$;

-- Is the chat open for new messages right now?
create or replace function public.consultation_chat_open(p_appointment_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.appointments a
    where a.id = p_appointment_id
      and a.status in ('booked', 'completed')
      and now() >= a.starts_at - interval '10 minutes'
      and now() <= a.starts_at + make_interval(mins => a.minutes + 30)
  );
$$;

revoke all on function public.consultation_role(text) from public, anon;
revoke all on function public.consultation_chat_open(text) from public, anon;
grant execute on function public.consultation_role(text) to authenticated;
grant execute on function public.consultation_chat_open(text) to authenticated;

alter table public.consultation_messages enable row level security;

drop policy if exists "Messages: people in the consultation read" on public.consultation_messages;
drop policy if exists "Messages: people in the consultation send" on public.consultation_messages;

create policy "Messages: people in the consultation read" on public.consultation_messages for select to authenticated
  using (public.consultation_role(appointment_id) is not null);

create policy "Messages: people in the consultation send" on public.consultation_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and sender_role = public.consultation_role(appointment_id)
    and public.consultation_chat_open(appointment_id)
  );

grant select, insert on public.consultation_messages to authenticated;

-- New messages arrive straight away (Supabase Realtime still applies the rules above)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'consultation_messages'
     ) then
    alter publication supabase_realtime add table public.consultation_messages;
  end if;
end $$;
