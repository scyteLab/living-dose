-- =====================================================================
-- Living Dose v0.52: CORPORATE WELLNESS. Run once in Supabase → SQL Editor. Safe to run again.
--  1. Staff add organisations and their administrators (no code changes needed)
--  2. Organisation admins invite employees by email (sent by the server)
--  3. Wellness challenges: employees choose to join; the organisation sees only totals
-- Individual health information never leaves the server: every report below is a count,
-- and any count from 1 to 4 is hidden.
-- =====================================================================

alter table public.organisations add column if not exists created_at timestamptz not null default now();
alter table public.organisations add column if not exists active boolean not null default true;

-- (No sample organisations are added on the live site: staff add real ones in Staff → Organisations.)

-- Joining only works for active organisations
create or replace function public.join_organisation(join_code text)
returns text language plpgsql security definer set search_path = public as $$
declare found_id text;
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  select id into found_id from organisations where code = upper(regexp_replace(join_code, '\s', '', 'g')) and active;
  if found_id is null then raise exception 'invalid-code'; end if;
  insert into organisation_members (user_id, org_id, consent_at)
  values (auth.uid(), found_id, now())
  on conflict (user_id) do update set org_id = excluded.org_id, consent_at = now(), joined_at = now();
  return found_id;
end $$;

-- The organisation an administrator looks after (for the portal header and invite page)
create or replace function public.org_admin_organisation()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id'; v jsonb;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  select jsonb_build_object('id', id, 'name', name, 'sector', sector, 'code', code, 'seats', seats,
           'enrolled', (select count(*) from organisation_members m where m.org_id = o.id),
           'invited', (select count(*) from org_invites i where i.org_id = o.id))
    into v from organisations o where id = v_org and active;
  if v is null then raise exception 'not-allowed'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- 1. staff: organisations
-- Everyone who can open everything (super admin, older staff accounts) can manage organisations
create or replace function public.staff_organisations()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('organisations') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'name', o.name, 'sector', o.sector, 'code', o.code, 'seats', o.seats, 'active', o.active,
      'enrolled', (select count(*) from organisation_members m where m.org_id = o.id),
      'admins', coalesce((select jsonb_agg(u.email order by u.email) from auth.users u
                 where u.raw_app_meta_data ->> 'role' = 'org_admin' and u.raw_app_meta_data ->> 'org_id' = o.id), '[]'::jsonb)
    ) order by o.active desc, o.name) from organisations o), '[]'::jsonb);
end $$;

-- Add (p_id null) or change an organisation. New ones get an id from the name and a fresh join code.
create or replace function public.staff_save_organisation(p_id text, p_name text, p_sector text, p_seats integer, p_active boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id text := p_id; v_code text; v_name text := trim(p_name);
begin
  if not staff_can('organisations') then raise exception 'not-allowed'; end if;
  if v_name is null or char_length(v_name) not between 2 and 80 then raise exception 'invalid-name'; end if;
  if p_sector not in ('manufacturing', 'education', 'insurance', 'finance', 'health', 'technology', 'government', 'retail', 'other') then raise exception 'invalid-sector'; end if;
  if p_seats is not null and p_seats not between 1 and 100000 then raise exception 'invalid-seats'; end if;
  if v_id is null then
    v_id := trim(both '-' from left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 40));
    if v_id = '' or exists (select 1 from organisations where id = v_id) then
      v_id := left(v_id, 33) || '-' || substr(md5(random()::text), 1, 6);
    end if;
    loop
      v_code := upper(substr(regexp_replace(v_name, '[^A-Za-z]', '', 'g') || 'LD', 1, 4)) || lpad((floor(random() * 10000))::int::text, 4, '0');
      exit when not exists (select 1 from organisations where code = v_code);
    end loop;
    insert into organisations (id, name, sector, code, seats, active) values (v_id, v_name, p_sector, v_code, p_seats, coalesce(p_active, true));
    insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'org.create', format('%s (%s), code %s', v_name, v_id, v_code));
  else
    update organisations set name = v_name, sector = p_sector, seats = p_seats, active = coalesce(p_active, active) where id = v_id;
    if not found then raise exception 'not-found'; end if;
    insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'org.update', format('%s (%s)%s', v_name, v_id, case when p_active = false then ': paused' else '' end));
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- A new join code (e.g. if the old one was shared too widely). Members already joined stay joined.
create or replace function public.staff_new_org_code(p_id text)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text; v_name text;
begin
  if not staff_can('organisations') then raise exception 'not-allowed'; end if;
  select name into v_name from organisations where id = p_id;
  if v_name is null then raise exception 'not-found'; end if;
  loop
    v_code := upper(substr(regexp_replace(v_name, '[^A-Za-z]', '', 'g') || 'LD', 1, 4)) || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from organisations where code = v_code);
  end loop;
  update organisations set code = v_code where id = p_id;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'org.code', format('%s: new join code', p_id));
  return v_code;
end $$;

-- Make someone an organisation's administrator (p_org_id = null removes it), by their sign-up email
create or replace function public.staff_set_org_admin(p_email text, p_org_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user auth.users; v_role text;
begin
  if not staff_can('organisations') then raise exception 'not-allowed'; end if;
  select * into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if not found then raise exception 'no-account'; end if;
  v_role := v_user.raw_app_meta_data ->> 'role';
  if v_role is not null and v_role <> 'org_admin' then raise exception 'has-staff-role'; end if;
  if p_org_id is null then
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role' - 'org_id' where id = v_user.id;
  else
    if not exists (select 1 from organisations where id = p_org_id) then raise exception 'not-found'; end if;
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'org_admin', 'org_id', p_org_id) where id = v_user.id;
  end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'org.admin', format('%s → %s', v_user.email, coalesce(p_org_id, 'removed')));
  return jsonb_build_object('email', v_user.email, 'org', p_org_id);
end $$;

-- ---------------------------------------------------------------- 2. invitations by email
-- Who has been invited (so nobody gets the same invite twice in a week). Written by the server only.
create table if not exists public.org_invites (
  org_id  text not null references public.organisations (id) on delete cascade,
  email   text not null check (char_length(email) <= 254),
  sent_at timestamptz not null default now(),
  primary key (org_id, email)
);
alter table public.org_invites enable row level security;
-- no policies: only the server (service role) reads and writes it

-- ---------------------------------------------------------------- 3. wellness challenges
create table if not exists public.org_challenges (
  id         uuid primary key default gen_random_uuid(),
  org_id     text not null references public.organisations (id) on delete cascade,
  kind       text not null check (kind in ('checkin', 'healthCheck')),
  title      text not null check (char_length(title) between 3 and 80),
  target     integer not null check (target between 1 and 60),
  starts_on  date not null,
  ends_on    date not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 92)
);
create index if not exists org_challenges_org_idx on public.org_challenges (org_id, ends_on desc);
alter table public.org_challenges enable row level security;
drop policy if exists "Challenges: members of the organisation read" on public.org_challenges;
create policy "Challenges: members of the organisation read" on public.org_challenges for select
  using (exists (select 1 from organisation_members m where m.user_id = auth.uid() and m.org_id = org_challenges.org_id));

create table if not exists public.challenge_participants (
  challenge_id uuid not null references public.org_challenges (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
alter table public.challenge_participants enable row level security;
drop policy if exists "Challenge entries: own read" on public.challenge_participants;
create policy "Challenge entries: own read" on public.challenge_participants for select using (auth.uid() = user_id);
drop policy if exists "Challenge entries: own leave" on public.challenge_participants;
create policy "Challenge entries: own leave" on public.challenge_participants for delete using (auth.uid() = user_id);
-- Joining goes through join_challenge() so it can check the organisation

-- How far one person is in one challenge (used only inside the functions below)
create or replace function public.challenge_progress(p_kind text, p_user uuid, p_from date, p_to date)
returns integer language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'checkin' then (select count(*)::int from health_checkins c where c.user_id = p_user and c.day between p_from and p_to)
    when 'healthCheck' then (select count(*)::int from health_checks h where h.user_id = p_user
                               and (h.created_at at time zone 'Africa/Lagos')::date between p_from and p_to)
    else 0 end
$$;
revoke all on function public.challenge_progress(text, uuid, date, date) from public, anon, authenticated;

-- Members: the challenges of their organisation, with their own progress
create or replace function public.my_challenges()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'kind', c.kind, 'title', c.title, 'target', c.target, 'startsOn', c.starts_on, 'endsOn', c.ends_on,
      'orgName', o.name,
      'joined', p.user_id is not null,
      'progress', case when p.user_id is null then 0 else challenge_progress(c.kind, auth.uid(), c.starts_on, c.ends_on) end
    ) order by c.ends_on), '[]'::jsonb)
  from organisation_members m
  join org_challenges c on c.org_id = m.org_id and c.ends_on >= (now() at time zone 'Africa/Lagos')::date - 7
  join organisations o on o.id = c.org_id
  left join challenge_participants p on p.challenge_id = c.id and p.user_id = auth.uid()
  where m.user_id = auth.uid()
$$;

create or replace function public.join_challenge(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  if not exists (select 1 from org_challenges c join organisation_members m on m.org_id = c.org_id
                  where c.id = p_id and m.user_id = auth.uid() and c.ends_on >= (now() at time zone 'Africa/Lagos')::date) then
    raise exception 'not-allowed';
  end if;
  insert into challenge_participants (challenge_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

-- Organisation admins: start or end a challenge, and see totals only
create or replace function public.org_create_challenge(p_kind text, p_title text, p_target integer, p_starts date, p_ends date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id'; v_id uuid;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  if p_ends < (now() at time zone 'Africa/Lagos')::date then raise exception 'invalid-dates'; end if;
  insert into org_challenges (org_id, kind, title, target, starts_on, ends_on)
  values (v_org, p_kind, trim(p_title), case when p_kind = 'healthCheck' then 1 else p_target end, p_starts, p_ends)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.org_end_challenge(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id'; v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  -- Not started yet: remove it. Running: finish it today.
  delete from org_challenges where id = p_id and org_id = v_org and starts_on > v_today;
  update org_challenges set ends_on = greatest(starts_on, v_today - 1) where id = p_id and org_id = v_org and ends_on >= v_today;
end $$;

create or replace function public.org_challenge_report()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id';
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', id, 'kind', kind, 'title', title, 'target', target, 'startsOn', starts_on, 'endsOn', ends_on,
        'enrolled', enrolled,
        'joined', case when joined between 1 and 4 then null else joined end,
        'reached', case when joined < 5 then null when reached between 1 and 4 then null else reached end,
        'smallGroup', joined between 1 and 4
      ) order by ends_on desc)
    from (
      select c.*,
        (select count(*) from organisation_members m where m.org_id = c.org_id) as enrolled,
        (select count(*) from challenge_participants p where p.challenge_id = c.id) as joined,
        (select count(*) from challenge_participants p where p.challenge_id = c.id
            and challenge_progress(c.kind, p.user_id, c.starts_on, c.ends_on) >= c.target) as reached
      from org_challenges c where c.org_id = v_org
    ) x), '[]'::jsonb);
end $$;

revoke all on function public.org_admin_organisation(), public.staff_organisations(), public.staff_save_organisation(text, text, text, integer, boolean),
  public.staff_new_org_code(text), public.staff_set_org_admin(text, text), public.my_challenges(), public.join_challenge(uuid),
  public.org_create_challenge(text, text, integer, date, date), public.org_end_challenge(uuid), public.org_challenge_report() from public, anon;
grant execute on function public.org_admin_organisation(), public.staff_organisations(), public.staff_save_organisation(text, text, text, integer, boolean),
  public.staff_new_org_code(text), public.staff_set_org_admin(text, text), public.my_challenges(), public.join_challenge(uuid),
  public.org_create_challenge(text, text, integer, date, date), public.org_end_challenge(uuid), public.org_challenge_report() to authenticated;
