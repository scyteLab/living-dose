-- v0.42: care plans.
-- A consultation summary can now carry a care plan: meal focus, nutrition and
-- activity advice, medicines, tests to do, what to check at home, suggested
-- health goals and when to get help urgently. The member sees it in My Care.
-- Safe to run more than once.

-- 1. Room for the plan on each summary
alter table public.consultation_summaries add column if not exists plan jsonb not null default '{}'::jsonb;

alter table public.consultation_summaries drop constraint if exists consultation_summaries_plan_check;
alter table public.consultation_summaries add constraint consultation_summaries_plan_check check (
  jsonb_typeof(plan) = 'object'
  and octet_length(plan::text) <= 8000
  and plan - array['nutrition', 'activity', 'medicines', 'warning', 'mealFocus', 'monitor', 'tests', 'goals'] = '{}'::jsonb
);

-- 2. Professionals save the summary and plan together
create or replace function public.save_care_plan(p_appointment_id text, p_summary text, p_next_steps text[], p_follow_up text, p_plan jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_pro text := my_professional_id(); v_steps text[]; v_plan jsonb := coalesce(p_plan, '{}'::jsonb);
begin
  if v_pro is null then raise exception 'not-allowed'; end if;
  if not exists (select 1 from appointments where id = p_appointment_id and professional_id = v_pro and status in ('booked', 'completed')) then
    raise exception 'not-found';
  end if;
  if p_summary is null or char_length(trim(p_summary)) < 20 or char_length(p_summary) > 4000 then raise exception 'invalid-summary'; end if;
  if p_follow_up is not null and p_follow_up not in ('2weeks', '4weeks', '3months') then raise exception 'invalid-follow-up'; end if;
  select coalesce(array_agg(left(trim(s), 200)), '{}') into v_steps from unnest(coalesce(p_next_steps, '{}')) s where trim(s) <> '';
  if array_length(v_steps, 1) > 6 then raise exception 'too-many-steps'; end if;
  if jsonb_typeof(v_plan) <> 'object' or octet_length(v_plan::text) > 8000 then raise exception 'invalid-plan'; end if;
  insert into consultation_summaries (appointment_id, professional_id, summary, next_steps, follow_up, plan, written_at)
  values (p_appointment_id, v_pro, trim(p_summary), v_steps, p_follow_up, v_plan, now())
  on conflict (appointment_id) do update
    set summary = excluded.summary, next_steps = excluded.next_steps, follow_up = excluded.follow_up, plan = excluded.plan, written_at = now();
  update appointments set status = 'completed' where id = p_appointment_id;
end $$;

revoke all on function public.save_care_plan(text, text, text[], text, jsonb) from public, anon;
grant execute on function public.save_care_plan(text, text, text[], text, jsonb) to authenticated;

-- 3. The member's progress on their plans follows them between devices
alter table public.user_documents drop constraint if exists user_documents_kind_check;
alter table public.user_documents add constraint user_documents_kind_check check (kind in (
  'mealPlan', 'planSeen', 'habits', 'diary', 'household', 'notifications',
  'community', 'savedArticles', 'articleFeedback', 'healthCheckDraft',
  'healthGoals', 'carePlanProgress'));
