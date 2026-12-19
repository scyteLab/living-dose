-- v0.41: lab results, prescriptions and other medical documents.
--
-- Files go in a private storage bucket, "health-records", in a folder named after
-- the member's user id. Only the member can add, see or delete their files.
-- A professional can see a document when the member booked them, ticked
-- "share my results" for that consultation, and left the document shared.
-- Safe to run more than once.

-- 1. The list of documents
create table if not exists public.health_documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('lab', 'prescription', 'scan', 'letter', 'other')),
  title       text not null check (char_length(title) between 1 and 120),
  taken_on    date,
  note        text check (char_length(note) <= 500),
  file_path   text not null unique,
  mime        text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes  int not null check (size_bytes > 0 and size_bytes <= 10485760),
  shared      boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists health_documents_user_idx on public.health_documents (user_id, created_at desc);

alter table public.health_documents enable row level security;

drop policy if exists "Documents: read own" on public.health_documents;
drop policy if exists "Documents: add own" on public.health_documents;
drop policy if exists "Documents: change own" on public.health_documents;
drop policy if exists "Documents: delete own" on public.health_documents;
create policy "Documents: read own"   on public.health_documents for select using (auth.uid() = user_id);
create policy "Documents: add own"    on public.health_documents for insert
  with check (auth.uid() = user_id and file_path like auth.uid()::text || '/%');
create policy "Documents: change own" on public.health_documents for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Documents: delete own" on public.health_documents for delete using (auth.uid() = user_id);

-- 2. What a professional can see, per consultation
create or replace view public.shared_documents as
  select a.id as appointment_id, d.id, d.kind, d.title, d.taken_on, d.note, d.file_path, d.mime, d.size_bytes, d.created_at
  from public.appointments a
  join public.health_documents d on d.user_id = a.user_id and d.shared
  where a.share_results and a.professional_id = public.my_professional_id();

-- 3. The private bucket (10 MB a file; photos and PDFs only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('health-records', 'health-records', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Health records: members upload own" on storage.objects;
drop policy if exists "Health records: members read own" on storage.objects;
drop policy if exists "Health records: members delete own" on storage.objects;
drop policy if exists "Health records: professionals read shared" on storage.objects;

create policy "Health records: members upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'health-records' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Health records: members read own" on storage.objects for select to authenticated
  using (bucket_id = 'health-records' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Health records: members delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'health-records' and (storage.foldername(name))[1] = auth.uid()::text);

-- Checked with the owner's rights, because professionals can't read the documents table directly
create or replace function public.can_read_shared_health_file(path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.health_documents d
    join public.appointments a on a.user_id = d.user_id
    where d.file_path = path
      and d.shared
      and a.share_results
      and a.professional_id = public.my_professional_id()
  );
$$;

revoke all on function public.can_read_shared_health_file(text) from public;
grant execute on function public.can_read_shared_health_file(text) to authenticated;

create policy "Health records: professionals read shared" on storage.objects for select to authenticated
  using (bucket_id = 'health-records' and public.can_read_shared_health_file(name));
