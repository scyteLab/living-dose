-- =====================================================================
-- Living Dose v0.59: SAVED ASSISTANT CHATS. Run once in Supabase → SQL Editor. Safe to run again.
-- Chats with the nutrition assistant are saved to the member's account, so they
-- follow them to any phone or computer they sign in on. Private to each member:
-- staff cannot read them through the app.
-- =====================================================================
create table if not exists public.assistant_chats (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null default 'New chat' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistant_chats_user_idx on public.assistant_chats (user_id, updated_at desc);

create table if not exists public.assistant_messages (
  id         uuid primary key default gen_random_uuid(),
  chat_id    uuid not null references public.assistant_chats (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  text       text not null check (char_length(text) between 1 and 6000),
  recipe_ids text[] not null default '{}' check (cardinality(recipe_ids) <= 5),
  risk       text not null default 'none' check (risk in ('none', 'professional', 'urgent')),
  created_at timestamptz not null default now()
);
create index if not exists assistant_messages_chat_idx on public.assistant_messages (chat_id, created_at);

alter table public.assistant_chats enable row level security;
alter table public.assistant_messages enable row level security;

drop policy if exists "Assistant chats: own" on public.assistant_chats;
create policy "Assistant chats: own" on public.assistant_chats for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A message must belong to one of the member's own chats
drop policy if exists "Assistant messages: own" on public.assistant_messages;
create policy "Assistant messages: own" on public.assistant_messages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.assistant_chats c where c.id = chat_id and c.user_id = auth.uid()));

grant select, insert, update, delete on public.assistant_chats, public.assistant_messages to authenticated;

-- Each new message moves its chat to the top of the list
create or replace function public.touch_assistant_chat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.assistant_chats set updated_at = now() where id = new.chat_id;
  return new;
end $$;
drop trigger if exists assistant_message_touch on public.assistant_messages;
create trigger assistant_message_touch after insert on public.assistant_messages
  for each row execute function public.touch_assistant_chat();
