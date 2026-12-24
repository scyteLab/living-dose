-- =====================================================================
-- Living Dose v0.57: FBS or RBS for check-in blood sugar. Run once in Supabase → SQL Editor. Safe to run again.
-- A fasting (FBS) and a random (RBS) reading have different normal ranges, so the daily
-- check-in now records which test it was. Older readings count as random.
-- =====================================================================
alter table public.health_checkins add column if not exists sugar_type text;
alter table public.health_checkins drop constraint if exists health_checkins_sugar_type_check;
alter table public.health_checkins add constraint health_checkins_sugar_type_check check (sugar_type in ('fasting', 'random'));

-- Professionals see which test it was (the new column goes at the end of the view)
create or replace view public.shared_checkins as
  select a.id as appointment_id, c.day, c.feeling, c.sleep, c.symptoms, c.systolic, c.diastolic, c.sugar_mgdl, c.flags, c.sugar_type
  from public.appointments a
  join public.health_checkins c
    on c.user_id = a.user_id
   and c.day >= (a.starts_at - interval '60 days')::date
   and c.day <= (a.starts_at + interval '1 day')::date
  where a.share_results and a.professional_id = public.my_professional_id();
