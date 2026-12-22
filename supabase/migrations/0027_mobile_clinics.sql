-- =====================================================================
-- Living Dose v0.53: MOBILE CLINICS AND SCREENINGS. Run once in Supabase → SQL Editor. Safe to run again.
-- The owner's pathway: register → screening → digital profile → results → consult → referral → follow-up.
--  · Clinic days (screening events), run by staff; organisations can request sponsored ones
--  · Members register; walk-ins get an account at the clinic (netlify/functions/screening-walkin.mjs)
--  · Clinic staff record results; the server works out the flags and the member is notified
--  · Members see results and referrals; organisations only ever see totals
-- =====================================================================

-- Who can run clinic days: super admin, older staff accounts, health admin and support admin
create or replace function public.staff_can(p_area text)
returns boolean language sql stable as $$
  select case public.staff_role()
    when 'admin'       then true
    when 'staff'       then p_area <> 'team'
    when 'health'      then p_area in ('appointments', 'review', 'screening')
    when 'nutrition'   then p_area in ('recipes', 'review')
    when 'marketplace' then p_area in ('orders', 'orders.update', 'catalogue')
    when 'finance'     then p_area in ('orders', 'pitch')
    when 'content'     then p_area in ('recipes', 'moderation')
    when 'support'     then p_area in ('orders', 'orders.update', 'appointments', 'moderation', 'waitlist', 'screening')
    else false
  end
$$;

create table if not exists public.screening_events (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 3 and 100),
  place      text not null check (char_length(place) between 3 and 200),
  area       text not null default '' check (char_length(area) <= 80),
  event_date date not null,
  starts     time not null,
  ends       time not null check (ends > starts),
  capacity   integer check (capacity between 1 and 5000),
  org_id     text references public.organisations (id) on delete set null,
  private    boolean not null default false,   -- only that organisation's members can see and register
  status     text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists screening_events_date_idx on public.screening_events (event_date);
alter table public.screening_events enable row level security;
drop policy if exists "Screenings: public and own organisation" on public.screening_events;
create policy "Screenings: public and own organisation" on public.screening_events for select
  using (status <> 'cancelled' and (not private or exists (
    select 1 from organisation_members m where m.user_id = auth.uid() and m.org_id = screening_events.org_id)));
grant select on public.screening_events to anon, authenticated;

create table if not exists public.screening_registrations (
  event_id      uuid not null references public.screening_events (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  registered_at timestamptz not null default now(),
  walk_in       boolean not null default false,
  attended_at   timestamptz,
  results       jsonb,
  flags         text[] not null default '{}',
  referral      text not null default 'none' check (referral in ('none', 'dietitian', 'doctor', 'urgent')),
  referral_note text check (char_length(referral_note) <= 300),
  recorded_by   uuid references auth.users (id),
  recorded_at   timestamptz,
  primary key (event_id, user_id)
);
alter table public.screening_registrations enable row level security;
drop policy if exists "Screening registrations: own read" on public.screening_registrations;
create policy "Screening registrations: own read" on public.screening_registrations for select using (auth.uid() = user_id);
-- Members register and cancel through the functions below; clinic staff record through staff functions

create table if not exists public.screening_requests (
  id             uuid primary key default gen_random_uuid(),
  org_id         text not null references public.organisations (id) on delete cascade,
  preferred_date date not null,
  place          text not null check (char_length(place) between 3 and 200),
  headcount      integer not null check (headcount between 5 and 5000),
  tests          text[] not null default '{bp,sugar,bmi}',
  notes          text not null default '' check (char_length(notes) <= 500),
  status         text not null default 'new' check (status in ('new', 'scheduled', 'declined')),
  event_id       uuid references public.screening_events (id) on delete set null,
  created_at     timestamptz not null default now()
);
alter table public.screening_requests enable row level security;

-- ---------------------------------------------------------------- flags (same rules as src/lib/screening/results.js)
create or replace function public.screening_flags(r jsonb)
returns text[] language plpgsql immutable as $$
declare f text[] := '{}'; sys numeric := (r ->> 'systolic')::numeric; dia numeric := (r ->> 'diastolic')::numeric;
  sugar numeric := (r ->> 'sugar')::numeric; fasting boolean := coalesce(r ->> 'sugarType', 'random') = 'fasting';
  w numeric := (r ->> 'weightKg')::numeric; h numeric := (r ->> 'heightCm')::numeric; bmi numeric;
begin
  if sys is not null and dia is not null then
    if sys >= 180 or dia >= 110 then f := array_append(f, 'bpSevere');
    elsif sys >= 140 or dia >= 90 then f := array_append(f, 'bpHigh');
    elsif sys >= 130 or dia >= 85 then f := array_append(f, 'bpRaised');
    elsif sys < 90 or dia < 60 then f := array_append(f, 'bpLow'); end if;
  end if;
  if sugar is not null then
    if sugar >= 300 then f := array_append(f, 'sugarVeryHigh');
    elsif sugar < 70 then f := array_append(f, 'sugarLow');
    elsif (fasting and sugar >= 126) or (not fasting and sugar >= 200) then f := array_append(f, 'sugarHigh');
    elsif fasting and sugar >= 100 then f := array_append(f, 'sugarRaised'); end if;
  end if;
  if w is not null and h is not null then
    bmi := round(w / ((h / 100) ^ 2), 1);
    if bmi < 18.5 then f := array_append(f, 'bmiUnder'); elsif bmi >= 30 then f := array_append(f, 'bmiObese'); elsif bmi >= 25 then f := array_append(f, 'bmiOver'); end if;
  end if;
  return f;
end $$;

-- ---------------------------------------------------------------- members
create or replace function public.register_screening(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e screening_events;
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  select * into e from screening_events where id = p_event;
  if not found or e.status <> 'open' or e.event_date < (now() at time zone 'Africa/Lagos')::date then raise exception 'not-open'; end if;
  if e.private and not exists (select 1 from organisation_members m where m.user_id = auth.uid() and m.org_id = e.org_id) then raise exception 'not-allowed'; end if;
  if e.capacity is not null and (select count(*) from screening_registrations r where r.event_id = p_event) >= e.capacity
     and not exists (select 1 from screening_registrations r where r.event_id = p_event and r.user_id = auth.uid()) then
    raise exception 'event-full';
  end if;
  insert into screening_registrations (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.cancel_screening(p_event uuid)
returns void language sql security definer set search_path = public as $$
  delete from screening_registrations where event_id = p_event and user_id = auth.uid() and results is null and attended_at is null
$$;

-- Upcoming clinic days with how many places are taken (no names)
create or replace function public.screening_events_open()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'title', e.title, 'place', e.place, 'area', e.area, 'date', e.event_date,
      'starts', to_char(e.starts, 'HH24:MI'), 'ends', to_char(e.ends, 'HH24:MI'), 'capacity', e.capacity, 'status', e.status,
      'sponsor', o.name, 'private', e.private,
      'registered', (select count(*) from screening_registrations r where r.event_id = e.id),
      'mine', exists (select 1 from screening_registrations r where r.event_id = e.id and r.user_id = auth.uid())
    ) order by e.event_date, e.starts), '[]'::jsonb)
  from screening_events e left join organisations o on o.id = e.org_id
  where e.status <> 'cancelled' and e.event_date >= (now() at time zone 'Africa/Lagos')::date
    and (not e.private or exists (select 1 from organisation_members m where m.user_id = auth.uid() and m.org_id = e.org_id))
$$;

-- The member's own screenings: upcoming and past, with results and referral
create or replace function public.my_screenings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'eventId', e.id, 'title', e.title, 'place', e.place, 'date', e.event_date,
      'starts', to_char(e.starts, 'HH24:MI'), 'ends', to_char(e.ends, 'HH24:MI'), 'status', e.status,
      'attended', r.attended_at is not null, 'results', r.results, 'flags', to_jsonb(r.flags),
      'referral', r.referral, 'referralNote', r.referral_note, 'recordedAt', r.recorded_at
    ) order by e.event_date desc), '[]'::jsonb)
  from screening_registrations r join screening_events e on e.id = r.event_id
  where r.user_id = auth.uid()
$$;

-- ---------------------------------------------------------------- clinic staff
create or replace function public.staff_screening_events()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'title', e.title, 'place', e.place, 'area', e.area, 'date', e.event_date,
      'starts', to_char(e.starts, 'HH24:MI'), 'ends', to_char(e.ends, 'HH24:MI'), 'capacity', e.capacity, 'status', e.status,
      'orgId', e.org_id, 'sponsor', o.name, 'private', e.private,
      'registered', (select count(*) from screening_registrations r where r.event_id = e.id),
      'screened', (select count(*) from screening_registrations r where r.event_id = e.id and r.results is not null)
    ) order by e.event_date desc, e.starts) from screening_events e left join organisations o on o.id = e.org_id), '[]'::jsonb);
end $$;

create or replace function public.staff_save_screening_event(p_id uuid, p_title text, p_place text, p_area text, p_date date,
  p_starts time, p_ends time, p_capacity integer, p_org_id text, p_private boolean, p_status text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id;
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  if p_org_id is not null and not exists (select 1 from organisations where id = p_org_id) then raise exception 'not-found'; end if;
  if v_id is null then
    insert into screening_events (title, place, area, event_date, starts, ends, capacity, org_id, private, status)
    values (trim(p_title), trim(p_place), coalesce(trim(p_area), ''), p_date, p_starts, p_ends, p_capacity, p_org_id,
            coalesce(p_private, false) and p_org_id is not null, coalesce(p_status, 'open'))
    returning id into v_id;
  else
    update screening_events set title = trim(p_title), place = trim(p_place), area = coalesce(trim(p_area), ''), event_date = p_date,
      starts = p_starts, ends = p_ends, capacity = p_capacity, org_id = p_org_id,
      private = coalesce(p_private, false) and p_org_id is not null, status = coalesce(p_status, status)
    where id = v_id;
    if not found then raise exception 'not-found'; end if;
  end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'screening.event', format('%s, %s (%s)', trim(p_title), p_date, coalesce(p_status, 'open')));
  return v_id;
end $$;

-- Everyone registered for a clinic day. Clinic staff need names to screen people.
create or replace function public.staff_screening_roster(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'userId', r.user_id, 'name', coalesce(nullif(p.first_name, ''), u.raw_user_meta_data ->> 'first_name', ''),
      'email', u.email, 'walkIn', r.walk_in, 'registeredAt', r.registered_at, 'attended', r.attended_at is not null,
      'results', r.results, 'flags', to_jsonb(r.flags), 'referral', r.referral, 'referralNote', r.referral_note
    ) order by r.results is not null, coalesce(p.first_name, u.email))
    from screening_registrations r join auth.users u on u.id = r.user_id left join profiles p on p.id = r.user_id
    where r.event_id = p_event), '[]'::jsonb);
end $$;

-- Record (or correct) someone's results. The server works out the flags; the member gets a notification.
create or replace function public.staff_record_screening(p_event uuid, p_user uuid, p_results jsonb, p_referral text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_flags text[]; v_title text; v_first boolean;
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  if p_referral not in ('none', 'dietitian', 'doctor', 'urgent') then raise exception 'invalid-step'; end if;
  if jsonb_typeof(p_results) <> 'object' or pg_column_size(p_results) > 4000 then raise exception 'invalid-step'; end if;
  if (p_results ? 'systolic' and ((p_results ->> 'systolic')::numeric not between 60 and 260))
     or (p_results ? 'diastolic' and ((p_results ->> 'diastolic')::numeric not between 30 and 160))
     or (p_results ? 'sugar' and ((p_results ->> 'sugar')::numeric not between 20 and 600))
     or (p_results ? 'weightKg' and ((p_results ->> 'weightKg')::numeric not between 2 and 300))
     or (p_results ? 'heightCm' and ((p_results ->> 'heightCm')::numeric not between 45 and 230)) then
    raise exception 'invalid-step';
  end if;
  v_flags := screening_flags(p_results);
  select results is null into v_first from screening_registrations where event_id = p_event and user_id = p_user;
  if not found then raise exception 'not-found'; end if;
  update screening_registrations set results = p_results, flags = v_flags,
    referral = case when v_flags && array['bpSevere', 'sugarVeryHigh'] then 'urgent' else p_referral end,
    referral_note = nullif(trim(coalesce(p_note, '')), ''),
    attended_at = coalesce(attended_at, now()), recorded_by = auth.uid(), recorded_at = now()
  where event_id = p_event and user_id = p_user;
  select title into v_title from screening_events where id = p_event;
  if v_first then
    insert into notifications (user_id, kind, title, body, url) values (p_user, 'screening',
      case when v_flags && array['bpSevere', 'sugarVeryHigh'] then 'Your screening results need attention today' else 'Your screening results are ready' end,
      format('Your results from %s are in your Living Dose account, with what they mean and what to do next.', v_title),
      '/health/screenings');
  end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'screening.result', format('%s: results recorded', v_title));
  return jsonb_build_object('flags', to_jsonb(v_flags));
end $$;

-- ---------------------------------------------------------------- organisations: sponsored screenings
create or replace function public.org_request_screening(p_date date, p_place text, p_headcount integer, p_tests text[], p_notes text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id'; v_id uuid;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  if p_date < (now() at time zone 'Africa/Lagos')::date + 7 then raise exception 'too-soon'; end if;
  if (select count(*) from screening_requests where org_id = v_org and status = 'new') >= 5 then raise exception 'too-many-bookings'; end if;
  insert into screening_requests (org_id, preferred_date, place, headcount, tests, notes)
  values (v_org, p_date, trim(p_place), p_headcount,
          coalesce((select array_agg(t) from unnest(p_tests) t where t in ('bp', 'sugar', 'bmi', 'eyes', 'dental')), '{bp,sugar,bmi}'),
          left(coalesce(trim(p_notes), ''), 500))
  returning id into v_id;
  return v_id;
end $$;

-- An organisation's requests and screening days, with totals only (nothing below 10 screened; counts 1–4 hidden)
create or replace function public.org_screenings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_org text := auth.jwt() -> 'app_metadata' ->> 'org_id';
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'org_admin' or v_org is null then raise exception 'not-allowed'; end if;
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'date', preferred_date, 'place', place, 'headcount', headcount,
        'tests', to_jsonb(tests), 'status', status, 'eventId', event_id, 'createdAt', created_at) order by created_at desc)
      from screening_requests where org_id = v_org), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(x order by x ->> 'date' desc) from (
      select jsonb_build_object('id', e.id, 'title', e.title, 'place', e.place, 'date', e.event_date,
        'starts', to_char(e.starts, 'HH24:MI'), 'ends', to_char(e.ends, 'HH24:MI'), 'status', e.status,
        'registered', n.registered, 'screened', n.screened,
        'raisedBp', case when n.screened < 10 or n.bp between 1 and 4 then null else n.bp end,
        'raisedSugar', case when n.screened < 10 or n.sugar between 1 and 4 then null else n.sugar end,
        'weight', case when n.screened < 10 or n.weight between 1 and 4 then null else n.weight end,
        'referred', case when n.screened < 10 or n.referred between 1 and 4 then null else n.referred end) as x
      from screening_events e
      cross join lateral (select count(*) as registered,
          count(*) filter (where r.results is not null) as screened,
          count(*) filter (where r.flags && array['bpRaised', 'bpHigh', 'bpSevere']) as bp,
          count(*) filter (where r.flags && array['sugarRaised', 'sugarHigh', 'sugarVeryHigh']) as sugar,
          count(*) filter (where r.flags && array['bmiOver', 'bmiObese']) as weight,
          count(*) filter (where r.referral <> 'none') as referred
        from screening_registrations r where r.event_id = e.id) n
      where e.org_id = v_org) t), '[]'::jsonb));
end $$;

create or replace function public.staff_screening_requests()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'orgId', q.org_id, 'orgName', o.name, 'date', q.preferred_date,
      'place', q.place, 'headcount', q.headcount, 'tests', to_jsonb(q.tests), 'notes', q.notes, 'status', q.status,
      'eventId', q.event_id, 'createdAt', q.created_at) order by q.status = 'new' desc, q.created_at desc)
    from screening_requests q join organisations o on o.id = q.org_id), '[]'::jsonb);
end $$;

create or replace function public.staff_update_screening_request(p_id uuid, p_status text, p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not staff_can('screening') then raise exception 'not-allowed'; end if;
  if p_status not in ('new', 'scheduled', 'declined') then raise exception 'invalid-step'; end if;
  update screening_requests set status = p_status, event_id = p_event where id = p_id;
  if not found then raise exception 'not-found'; end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'screening.request', format('request %s → %s', left(p_id::text, 8), p_status));
end $$;

revoke all on function public.screening_flags(jsonb) from public, anon;
revoke all on function public.register_screening(uuid), public.cancel_screening(uuid), public.my_screenings(),
  public.staff_screening_events(), public.staff_save_screening_event(uuid, text, text, text, date, time, time, integer, text, boolean, text),
  public.staff_screening_roster(uuid), public.staff_record_screening(uuid, uuid, jsonb, text, text),
  public.org_request_screening(date, text, integer, text[], text), public.org_screenings(),
  public.staff_screening_requests(), public.staff_update_screening_request(uuid, text, uuid) from public, anon;
grant execute on function public.register_screening(uuid), public.cancel_screening(uuid), public.my_screenings(),
  public.staff_screening_events(), public.staff_save_screening_event(uuid, text, text, text, date, time, time, integer, text, boolean, text),
  public.staff_screening_roster(uuid), public.staff_record_screening(uuid, uuid, jsonb, text, text),
  public.org_request_screening(date, text, integer, text[], text), public.org_screenings(),
  public.staff_screening_requests(), public.staff_update_screening_request(uuid, text, uuid) to authenticated;
grant execute on function public.screening_events_open() to anon, authenticated;

-- For the walk-in function only (server key): find an account by email
create or replace function public.service_user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke all on function public.service_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.service_user_id_by_email(text) to service_role;
