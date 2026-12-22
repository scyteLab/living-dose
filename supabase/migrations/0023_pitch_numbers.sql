-- =====================================================================
-- Living Dose v0.47: PITCH NUMBERS. Run once in Supabase → SQL Editor. Safe to run again.
-- One server function adds up the headline numbers (members, shop, care, engagement)
-- for the Staff → Pitch numbers page. Only the super admin and finance admin can run it.
-- It returns totals only: no names, emails or health details.
-- =====================================================================

-- Finance admin can now also open Pitch numbers (everything else unchanged from 0022)
create or replace function public.staff_can(p_area text)
returns boolean language sql stable as $$
  select case public.staff_role()
    when 'admin'       then true
    when 'staff'       then p_area <> 'team'
    when 'health'      then p_area in ('appointments', 'review')
    when 'nutrition'   then p_area in ('recipes', 'review')
    when 'marketplace' then p_area in ('orders', 'orders.update', 'catalogue')
    when 'finance'     then p_area in ('orders', 'pitch')
    when 'content'     then p_area in ('recipes', 'moderation')
    when 'support'     then p_area in ('orders', 'orders.update', 'appointments', 'moderation', 'waitlist')
    else false
  end
$$;

create or replace function public.staff_pitch_numbers()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_since timestamptz := now() - interval '30 days';
  v_months jsonb;
  v_goals jsonb;
begin
  if not staff_can('pitch') then raise exception 'not-allowed'; end if;

  -- Last 6 months, oldest first: new members, orders, delivered sales, consultations
  select coalesce(jsonb_agg(jsonb_build_object(
           'month', to_char(m, 'YYYY-MM'),
           'members', (select count(*) from auth.users u where date_trunc('month', u.created_at) = m),
           'orders', (select count(*) from orders o where o.status <> 'cancelled' and date_trunc('month', o.created_at) = m),
           'sales', (select coalesce(sum(o.total), 0) from orders o where o.status = 'delivered' and date_trunc('month', o.created_at) = m),
           'consultations', (select count(*) from appointments a where a.status in ('booked', 'completed') and date_trunc('month', a.starts_at) = m)
         ) order by m), '[]'::jsonb)
    into v_months
    from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m;

  -- What members joined for (top 5 goals)
  select coalesce(jsonb_agg(jsonb_build_object('goal', goal, 'count', n) order by n desc), '[]'::jsonb)
    into v_goals
    from (select g as goal, count(*) as n from profiles, unnest(goals) g group by g order by count(*) desc limit 5) x;

  return jsonb_build_object(
    'asOf', now(),
    'members', jsonb_build_object(
      'total',     (select count(*) from auth.users),
      'onboarded', (select count(*) from profiles where onboarded_at is not null),
      'new30',     (select count(*) from auth.users where created_at >= v_since),
      'active30',  (select count(*) from auth.users where last_sign_in_at >= v_since),
      'families',  (select count(*) from family_links)
    ),
    'shop', jsonb_build_object(
      'orders',    (select count(*) from orders where status <> 'cancelled'),
      'delivered', (select count(*) from orders where status = 'delivered'),
      'sales',     (select coalesce(sum(total), 0) from orders where status = 'delivered'),
      'buyers',    (select count(distinct user_id) from orders where status <> 'cancelled'),
      'repeatBuyers', (select count(*) from (select user_id from orders where status <> 'cancelled' group by user_id having count(*) >= 2) r),
      'paidOnline', (select count(*) from orders where payment_status = 'paid' and payment = 'paystack')
    ),
    'care', jsonb_build_object(
      'booked',        (select count(*) from appointments where status in ('booked', 'completed')),
      'completed',     (select count(*) from appointments where status = 'completed'),
      'fees',          (select coalesce(sum(fee), 0) from appointments where status = 'completed'),
      'professionals', (select count(*) from professionals where active)
    ),
    'engagement', jsonb_build_object(
      'healthChecks',   (select count(*) from health_checks),
      'checkins',       (select count(*) from health_checkins),
      'checkins30',     (select count(*) from health_checkins where created_at >= v_since),
      'communityPosts', (select count(*) from community_posts where not hidden),
      'organisations',  (select count(*) from organisations)
    ),
    'months', v_months,
    'goals', v_goals
  );
end $$;

revoke all on function public.staff_pitch_numbers() from public, anon;
grant execute on function public.staff_pitch_numbers() to authenticated;
