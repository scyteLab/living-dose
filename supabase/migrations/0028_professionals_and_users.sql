-- =====================================================================
-- Living Dose v0.54: PROFESSIONAL ONBOARDING AND USER MANAGEMENT. Run once in Supabase → SQL Editor.
-- Safe to run again.
--  1. Professionals apply in the app: profile, registration details and a licence document
--  2. Staff verify them; approval creates their public profile and opens their portal
--  3. Registration numbers are never public (only staff see them)
--  4. Staff find members and can suspend or restore an account
-- =====================================================================

-- Who can do what: professionals (super admin, health admin), users (super admin, support admin)
create or replace function public.staff_can(p_area text)
returns boolean language sql stable as $$
  select case public.staff_role()
    when 'admin'       then true
    when 'staff'       then p_area <> 'team'
    when 'health'      then p_area in ('appointments', 'review', 'screening', 'professionals')
    when 'nutrition'   then p_area in ('recipes', 'review')
    when 'marketplace' then p_area in ('orders', 'orders.update', 'catalogue')
    when 'finance'     then p_area in ('orders', 'pitch')
    when 'content'     then p_area in ('recipes', 'moderation')
    when 'support'     then p_area in ('orders', 'orders.update', 'appointments', 'moderation', 'waitlist', 'screening', 'users')
    else false
  end
$$;

alter table public.professionals add column if not exists user_id uuid unique references auth.users (id) on delete set null;
alter table public.professionals add column if not exists created_at timestamptz not null default now();

-- The public can read profiles, but never the registration details
revoke select on public.professionals from anon, authenticated;
grant select (id, name, title, specialty, years, languages, focus, types, fees, schedule, bio, education, verified_at, active)
  on public.professionals to anon, authenticated;

-- ---------------------------------------------------------------- 1. applications
create table if not exists public.pro_applications (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null unique references auth.users (id) on delete cascade,
  status              text not null default 'submitted' check (status in ('submitted', 'changes', 'approved', 'rejected')),
  name                text not null check (char_length(name) between 3 and 80),
  title               text not null check (char_length(title) between 3 and 80),
  specialty           text not null check (specialty in ('dietitian', 'doctor', 'psychologist', 'coach')),
  years               smallint not null check (years between 0 and 60),
  languages           text[] not null check (cardinality(languages) between 1 and 6),
  focus               text[] not null default '{}' check (cardinality(focus) <= 6),
  types               text[] not null check (cardinality(types) between 1 and 3 and types <@ array['video', 'voice', 'chat']),
  fees                jsonb not null,
  schedule            jsonb not null,
  bio                 text not null check (char_length(bio) between 40 and 600),
  education           text[] not null default '{}' check (cardinality(education) <= 5),
  registration_body   text not null check (char_length(registration_body) between 3 and 120),
  registration_number text not null check (char_length(registration_number) between 2 and 40),
  document_path       text not null check (char_length(document_path) <= 300),
  staff_note          text check (char_length(staff_note) <= 500),
  professional_id     text references public.professionals (id) on delete set null,
  submitted_at        timestamptz not null default now(),
  reviewed_at         timestamptz,
  reviewed_by         uuid references auth.users (id)
);
alter table public.pro_applications enable row level security;
drop policy if exists "Pro applications: own read" on public.pro_applications;
create policy "Pro applications: own read" on public.pro_applications for select using (auth.uid() = user_id);

-- Licence and certificate files: private; the applicant and verifying staff only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('credentials', 'credentials', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Credentials: applicant uploads own" on storage.objects;
create policy "Credentials: applicant uploads own" on storage.objects for insert to authenticated
  with check (bucket_id = 'credentials' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Credentials: applicant and staff read" on storage.objects;
create policy "Credentials: applicant and staff read" on storage.objects for select to authenticated
  using (bucket_id = 'credentials' and ((storage.foldername(name))[1] = auth.uid()::text or public.staff_can('professionals')));

-- Fees: naira per consultation type it offers. Schedule: weekday "0"–"6" → [start hour, end hour].
create or replace function public.valid_pro_offer(p_types text[], p_fees jsonb, p_schedule jsonb)
returns boolean language plpgsql immutable as $$
declare t text; k text; v jsonb;
begin
  if jsonb_typeof(p_fees) <> 'object' or jsonb_typeof(p_schedule) <> 'object' then return false; end if;
  foreach t in array p_types loop
    if coalesce(jsonb_typeof(p_fees -> t), '') <> 'number' or (p_fees ->> t)::numeric not between 1000 and 200000 then return false; end if;
  end loop;
  if (select count(*) from jsonb_object_keys(p_schedule)) = 0 then return false; end if;
  for k, v in select * from jsonb_each(p_schedule) loop
    if k !~ '^[0-6]$' or coalesce(jsonb_typeof(v), '') <> 'array' or jsonb_array_length(v) <> 2 then return false; end if;
    if (v ->> 0)::int not between 5 and 22 or (v ->> 1)::int not between 6 and 23 or (v ->> 1)::int <= (v ->> 0)::int then return false; end if;
  end loop;
  return true;
end $$;

-- Apply, or apply again after "changes requested" or a rejection
create or replace function public.submit_pro_application(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_status text; v_types text[]; v_langs text[]; v_focus text[]; v_edu text[];
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> '' then raise exception 'has-staff-role'; end if;
  select status into v_status from pro_applications where user_id = auth.uid();
  if v_status in ('submitted', 'approved') then raise exception 'already-applied'; end if;
  select coalesce(array_agg(x), '{}') into v_types from jsonb_array_elements_text(p -> 'types') x;
  select coalesce(array_agg(x), '{}') into v_langs from jsonb_array_elements_text(p -> 'languages') x;
  select coalesce(array_agg(x), '{}') into v_focus from jsonb_array_elements_text(p -> 'focus') x;
  select coalesce(array_agg(trim(x)), '{}') into v_edu from jsonb_array_elements_text(p -> 'education') x where trim(x) <> '';
  if not valid_pro_offer(v_types, p -> 'fees', p -> 'schedule') then raise exception 'invalid-offer'; end if;
  if (p ->> 'documentPath') is null or split_part(p ->> 'documentPath', '/', 1) <> auth.uid()::text then raise exception 'invalid-document'; end if;
  insert into pro_applications (user_id, status, name, title, specialty, years, languages, focus, types, fees, schedule, bio, education,
                                registration_body, registration_number, document_path, staff_note, submitted_at, reviewed_at, reviewed_by)
  values (auth.uid(), 'submitted', trim(p ->> 'name'), trim(p ->> 'title'), p ->> 'specialty', (p ->> 'years')::smallint, v_langs, v_focus, v_types,
          p -> 'fees', p -> 'schedule', trim(p ->> 'bio'), v_edu, trim(p ->> 'registrationBody'), upper(trim(p ->> 'registrationNumber')),
          p ->> 'documentPath', null, now(), null, null)
  on conflict (user_id) do update set status = 'submitted', name = excluded.name, title = excluded.title, specialty = excluded.specialty,
    years = excluded.years, languages = excluded.languages, focus = excluded.focus, types = excluded.types, fees = excluded.fees,
    schedule = excluded.schedule, bio = excluded.bio, education = excluded.education, registration_body = excluded.registration_body,
    registration_number = excluded.registration_number, document_path = excluded.document_path, submitted_at = now()
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- 2. verification
create or replace function public.staff_pro_applications()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('professionals') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email)
            order by a.status = 'submitted' desc, a.submitted_at desc)
    from pro_applications a join auth.users u on u.id = a.user_id), '[]'::jsonb);
end $$;

create or replace function public.staff_review_pro_application(p_id uuid, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a pro_applications; v_pro text; v_role text;
begin
  if not staff_can('professionals') then raise exception 'not-allowed'; end if;
  if p_decision not in ('approve', 'changes', 'reject') then raise exception 'invalid-step'; end if;
  select * into a from pro_applications where id = p_id for update;
  if not found then raise exception 'not-found'; end if;
  if a.status <> 'submitted' then raise exception 'invalid-step'; end if;
  if p_decision <> 'approve' and coalesce(trim(p_note), '') = '' then raise exception 'note-needed'; end if;

  if p_decision = 'approve' then
    select raw_app_meta_data ->> 'role' into v_role from auth.users where id = a.user_id;
    if v_role is not null and v_role <> 'professional' then raise exception 'has-staff-role'; end if;
    v_pro := trim(both '-' from left(regexp_replace(lower(a.name), '[^a-z0-9]+', '-', 'g'), 40));
    if exists (select 1 from professionals where id = v_pro) then v_pro := left(v_pro, 33) || '-' || substr(md5(random()::text), 1, 6); end if;
    insert into professionals (id, name, title, specialty, years, languages, focus, types, fees, schedule, bio, education,
                               registration_body, registration_number, verified_at, active, user_id)
    values (v_pro, a.name, a.title, a.specialty, a.years, a.languages, a.focus, a.types, a.fees, a.schedule, a.bio, a.education,
            a.registration_body, a.registration_number, now(), true, a.user_id);
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'professional', 'professional_id', v_pro)
     where id = a.user_id;
    update pro_applications set status = 'approved', professional_id = v_pro, staff_note = nullif(trim(coalesce(p_note, '')), ''),
      reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
    insert into notifications (user_id, kind, title, body, url) values (a.user_id, 'pro-approved', 'You’re verified on Living Dose',
      'Welcome! Your profile is now live. Sign out and back in to open your professional portal.', '/pro');
  else
    update pro_applications set status = case p_decision when 'changes' then 'changes' else 'rejected' end,
      staff_note = trim(p_note), reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
    insert into notifications (user_id, kind, title, body, url) values (a.user_id, 'pro-review',
      case p_decision when 'changes' then 'Your application needs a change' else 'About your Living Dose application' end,
      left(trim(p_note), 300), '/professionals/apply');
  end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'pro.' || p_decision, a.name || coalesce(' → ' || v_pro, ''));
  return jsonb_build_object('status', p_decision, 'professionalId', v_pro);
end $$;

create or replace function public.staff_professionals()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('professionals') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'title', p.title, 'specialty', p.specialty,
      'registrationBody', p.registration_body, 'registrationNumber', p.registration_number, 'verifiedAt', p.verified_at,
      'active', p.active, 'email', u.email,
      'consultations', (select count(*) from appointments a where a.professional_id = p.id and a.status = 'completed'),
      'upcoming', (select count(*) from appointments a where a.professional_id = p.id and a.status = 'booked' and a.starts_at > now()))
    order by p.active desc, p.name) from professionals p left join auth.users u on u.id = p.user_id), '[]'::jsonb);
end $$;

-- Pause (no new bookings, hidden from the directory) or restore a professional
create or replace function public.staff_set_professional_active(p_id text, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not staff_can('professionals') then raise exception 'not-allowed'; end if;
  update professionals set active = p_active where id = p_id;
  if not found then raise exception 'not-found'; end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'pro.active', format('%s: %s', p_id, case when p_active then 'restored' else 'paused' end));
end $$;

-- ---------------------------------------------------------------- 4. users
create or replace function public.staff_find_users(p_query text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := lower(trim(coalesce(p_query, '')));
begin
  if not staff_can('users') then raise exception 'not-allowed'; end if;
  if char_length(q) < 3 then raise exception 'query-too-short'; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', u.id, 'email', u.email, 'name', coalesce(p.first_name, u.raw_user_meta_data ->> 'first_name', ''),
        'createdAt', u.created_at, 'lastSignIn', u.last_sign_in_at, 'role', u.raw_app_meta_data ->> 'role',
        'suspended', u.banned_until is not null and u.banned_until > now(),
        'org', (select o.name from organisation_members m join organisations o on o.id = m.org_id where m.user_id = u.id),
        'orders', (select count(*) from orders o where o.user_id = u.id),
        'consultations', (select count(*) from appointments a where a.user_id = u.id)) as x
    from auth.users u left join profiles p on p.id = u.id
    where lower(u.email) like '%' || q || '%' or lower(coalesce(p.first_name, '')) like '%' || q || '%' or u.id::text = q
    order by u.last_sign_in_at desc nulls last
    limit 25) t), '[]'::jsonb);
end $$;

-- Suspend (they can't sign in or use the app) or restore an account. Team accounts are managed on the Team page.
create or replace function public.staff_set_user_suspended(p_user uuid, p_suspend boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_role text; v_email text;
begin
  if not staff_can('users') then raise exception 'not-allowed'; end if;
  if p_user = auth.uid() then raise exception 'own-role'; end if;
  select raw_app_meta_data ->> 'role', email into v_role, v_email from auth.users where id = p_user;
  if not found then raise exception 'not-found'; end if;
  if v_role in ('admin', 'staff', 'health', 'nutrition', 'marketplace', 'finance', 'content', 'support') then raise exception 'has-staff-role'; end if;
  if p_suspend and coalesce(trim(p_reason), '') = '' then raise exception 'note-needed'; end if;
  update auth.users set banned_until = case when p_suspend then 'infinity'::timestamptz else null end where id = p_user;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), case when p_suspend then 'user.suspend' else 'user.restore' end,
    format('%s%s', v_email, case when p_suspend then ': ' || left(trim(p_reason), 200) else '' end));
end $$;

revoke all on function public.valid_pro_offer(text[], jsonb, jsonb) from public, anon;
revoke all on function public.submit_pro_application(jsonb), public.staff_pro_applications(), public.staff_review_pro_application(uuid, text, text),
  public.staff_professionals(), public.staff_set_professional_active(text, boolean), public.staff_find_users(text),
  public.staff_set_user_suspended(uuid, boolean, text) from public, anon;
grant execute on function public.submit_pro_application(jsonb), public.staff_pro_applications(), public.staff_review_pro_application(uuid, text, text),
  public.staff_professionals(), public.staff_set_professional_active(text, boolean), public.staff_find_users(text),
  public.staff_set_user_suspended(uuid, boolean, text) to authenticated;
