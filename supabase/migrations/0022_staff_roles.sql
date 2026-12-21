-- =====================================================================
-- Living Dose v0.46: STAFF ROLES. Run once in Supabase → SQL Editor. Safe to run again.
--
-- Each staff member gets ONE role, and the server only lets them into their area:
--   admin        Super admin: everything, plus the Team page (give/remove access)
--   health       Health admin: consultations, clinical review
--   nutrition    Nutrition admin: recipes, clinical review
--   marketplace  Marketplace admin: orders (can move them on), shop catalogue
--   finance      Finance admin: orders and payments (view only)
--   content      Content admin: recipes, community moderation
--   support      Support admin: orders, consultations, moderation, waitlist and messages
--   staff        (older accounts) every area except the Team page
--
-- After this, the owner gives roles from Staff → Team. No more SQL needed for that.
-- =====================================================================

create or replace function public.staff_role()
returns text language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;

create or replace function public.staff_can(p_area text)
returns boolean language sql stable as $$
  select case public.staff_role()
    when 'admin'       then true
    when 'staff'       then p_area <> 'team'
    when 'health'      then p_area in ('appointments', 'review')
    when 'nutrition'   then p_area in ('recipes', 'review')
    when 'marketplace' then p_area in ('orders', 'orders.update', 'catalogue')
    when 'finance'     then p_area in ('orders')
    when 'content'     then p_area in ('recipes', 'moderation')
    when 'support'     then p_area in ('orders', 'orders.update', 'appointments', 'moderation', 'waitlist')
    else false
  end
$$;

-- Anyone on the team (any role): used for writing to the activity log
create or replace function public.is_staff()
returns boolean language sql stable as $$
  select public.staff_role() in ('admin', 'staff', 'health', 'nutrition', 'marketplace', 'finance', 'content', 'support')
$$;

-- ---------------------------------------------------------------- table rules by area
drop policy if exists "Orders: staff read" on public.orders;
drop policy if exists "Orders: staff update" on public.orders;
create policy "Orders: staff read"   on public.orders for select using (public.staff_can('orders'));
create policy "Orders: staff update" on public.orders for update using (public.staff_can('orders.update')) with check (public.staff_can('orders.update'));

drop policy if exists "Order items: staff read" on public.order_items;
create policy "Order items: staff read" on public.order_items for select using (public.staff_can('orders'));

drop policy if exists "Payments: staff read" on public.payments;
create policy "Payments: staff read" on public.payments for select using (public.staff_can('orders'));

drop policy if exists "Appointments: staff read" on public.appointments;
drop policy if exists "Appointments: staff update" on public.appointments;
create policy "Appointments: staff read"   on public.appointments for select using (public.staff_can('appointments'));
create policy "Appointments: staff update" on public.appointments for update using (public.staff_can('appointments')) with check (public.staff_can('appointments'));

drop policy if exists "Reports: staff read" on public.community_reports;
drop policy if exists "Reports: staff resolve" on public.community_reports;
create policy "Reports: staff read"    on public.community_reports for select using (public.staff_can('moderation'));
create policy "Reports: staff resolve" on public.community_reports for update using (public.staff_can('moderation')) with check (public.staff_can('moderation'));

drop policy if exists "Posts: staff hide" on public.community_posts;
drop policy if exists "Posts: staff read" on public.community_posts;
drop policy if exists "Replies: staff hide" on public.community_replies;
drop policy if exists "Replies: staff read" on public.community_replies;
create policy "Posts: staff hide"   on public.community_posts   for update using (public.staff_can('moderation')) with check (public.staff_can('moderation'));
create policy "Posts: staff read"   on public.community_posts   for select using (public.staff_can('moderation'));
create policy "Replies: staff hide" on public.community_replies for update using (public.staff_can('moderation')) with check (public.staff_can('moderation'));
create policy "Replies: staff read" on public.community_replies for select using (public.staff_can('moderation'));

drop policy if exists "Activity: staff read" on public.staff_activity;
create policy "Activity: staff read" on public.staff_activity for select using (public.staff_can('activity'));

drop policy if exists "Contact: staff read" on public.contact_messages;
create policy "Contact: staff read" on public.contact_messages for select using (public.staff_can('waitlist'));

-- ---------------------------------------------------------------- staff actions by area
create or replace function public.set_order_status(p_order_id text, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order  orders;
  v_steps  text[] := array['placed', 'packed', 'onTheWay', 'delivered'];
  v_from   integer;
  v_to     integer;
begin
  if not staff_can('orders.update') then raise exception 'not-allowed'; end if;
  select * into v_order from orders where id = p_order_id for update;
  if not found then raise exception 'not-found'; end if;
  if v_order.status in ('delivered', 'cancelled') then raise exception 'order-closed'; end if;
  if p_status <> 'cancelled' then
    v_from := array_position(v_steps, v_order.status);
    v_to := array_position(v_steps, p_status);
    if v_to is null or v_to <> v_from + 1 then raise exception 'invalid-step'; end if;
    if v_order.payment = 'paystack' and v_order.payment_status <> 'paid' then raise exception 'awaiting-payment'; end if;
  end if;
  update orders
     set status = p_status,
         paid = paid or p_status = 'delivered',
         payment_status = case when p_status = 'delivered' and payment = 'payOnDelivery' then 'paid' else payment_status end,
         history = history || jsonb_build_object('status', p_status, 'at', now(), 'by', auth.uid())
   where id = p_order_id;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'order.status', p_order_id || ' → ' || p_status);
  return jsonb_build_object('id', p_order_id, 'status', p_status);
end $$;

create or replace function public.resolve_report(p_report_id bigint, p_decision text)
returns void language plpgsql security definer set search_path = public as $$
declare v_report community_reports;
begin
  if not staff_can('moderation') then raise exception 'not-allowed'; end if;
  if p_decision not in ('remove', 'keep') then raise exception 'invalid-decision'; end if;
  select * into v_report from community_reports where id = p_report_id;
  if not found then raise exception 'not-found'; end if;
  if v_report.post_id is not null then
    if p_decision = 'remove' then update community_posts set hidden = true where id = v_report.post_id; end if;
    update community_reports set status = case when p_decision = 'remove' then 'removed' else 'kept' end, resolved_at = now()
     where post_id = v_report.post_id and status = 'open';
  else
    if p_decision = 'remove' then update community_replies set hidden = true where id = v_report.reply_id; end if;
    update community_reports set status = case when p_decision = 'remove' then 'removed' else 'kept' end, resolved_at = now()
     where reply_id = v_report.reply_id and status = 'open';
  end if;
  insert into staff_activity (staff_id, action, detail)
  values (auth.uid(), 'moderation.' || p_decision, coalesce('post ' || v_report.post_id, 'reply ' || v_report.reply_id) || ' (' || v_report.reason || ')');
end $$;

create or replace function public.staff_update_product(p_id text, p_name text, p_unit text, p_price integer, p_active boolean, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_old products; v_changes text[] := '{}';
begin
  if not staff_can('catalogue') then raise exception 'not-allowed'; end if;
  select * into v_old from products where id = p_id;
  if not found then raise exception 'not-found'; end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 80 then raise exception 'invalid-name'; end if;
  if p_unit is null or char_length(trim(p_unit)) not between 1 and 60 then raise exception 'invalid-unit'; end if;
  if p_price is null or p_price < 0 or p_price > 10000000 then raise exception 'invalid-price'; end if;

  if trim(p_name) <> v_old.name then v_changes := v_changes || format('name "%s" → "%s"', v_old.name, trim(p_name)); end if;
  if trim(p_unit) <> v_old.unit then v_changes := v_changes || format('size "%s" → "%s"', v_old.unit, trim(p_unit)); end if;
  if p_price <> v_old.price then v_changes := v_changes || format('price ₦%s → ₦%s', v_old.price, p_price); end if;
  if coalesce(p_hidden, false) <> v_old.hidden then v_changes := v_changes || case when p_hidden then 'hidden' else 'shown' end; end if;
  if (coalesce(p_active, true) and not coalesce(p_hidden, false)) <> v_old.active and not coalesce(p_hidden, false) and not v_old.hidden then
    v_changes := v_changes || case when p_active then 'back in stock' else 'out of stock' end;
  end if;

  update products
     set name = trim(p_name), unit = trim(p_unit), price = p_price,
         hidden = coalesce(p_hidden, false),
         active = coalesce(p_active, true) and not coalesce(p_hidden, false),
         updated_at = now()
   where id = p_id;

  if array_length(v_changes, 1) > 0 then
    insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'product.update', p_id || ': ' || array_to_string(v_changes, '; '));
  end if;
end $$;

create or replace function public.staff_update_shop_settings(p_delivery_fee integer, p_free_delivery_from integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_old shop_settings;
begin
  if not staff_can('catalogue') then raise exception 'not-allowed'; end if;
  if p_delivery_fee is null or p_delivery_fee < 0 or p_delivery_fee > 100000 then raise exception 'invalid-fee'; end if;
  if p_free_delivery_from is null or p_free_delivery_from < 0 or p_free_delivery_from > 10000000 then raise exception 'invalid-threshold'; end if;
  select * into v_old from shop_settings where id = 1;
  update shop_settings set delivery_fee = p_delivery_fee, free_delivery_from = p_free_delivery_from where id = 1;
  insert into staff_activity (staff_id, action, detail)
  values (auth.uid(), 'shop.settings', format('delivery ₦%s → ₦%s; free from ₦%s → ₦%s', v_old.delivery_fee, p_delivery_fee, v_old.free_delivery_from, p_free_delivery_from));
end $$;

create or replace function public.staff_set_recipe_hidden(p_id text, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not staff_can('recipes') then raise exception 'not-allowed'; end if;
  if p_id is null or p_id !~ '^[a-z0-9-]{2,80}$' then raise exception 'invalid-recipe'; end if;
  insert into recipe_settings (id, hidden, updated_at, updated_by) values (p_id, coalesce(p_hidden, false), now(), auth.uid())
  on conflict (id) do update set hidden = excluded.hidden, updated_at = now(), updated_by = auth.uid();
  insert into staff_activity (staff_id, action, detail)
  values (auth.uid(), 'recipe.visibility', p_id || case when p_hidden then ': hidden' else ': shown' end);
end $$;

-- ---------------------------------------------------------------- Team page (super admin only)
-- Everyone who has a staff role, with when they last signed in
create or replace function public.staff_team()
returns table (user_id uuid, email text, name text, role text, last_sign_in timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not staff_can('team') then raise exception 'not-allowed'; end if;
  return query
    select u.id, u.email::text, coalesce(u.raw_user_meta_data ->> 'first_name', '')::text,
           (u.raw_app_meta_data ->> 'role')::text, u.last_sign_in_at
      from auth.users u
     where u.raw_app_meta_data ->> 'role' in ('admin', 'staff', 'health', 'nutrition', 'marketplace', 'finance', 'content', 'support')
     order by u.raw_app_meta_data ->> 'role', u.email;
end $$;

-- Give, change or remove (p_role = 'none') someone's staff role by their sign-up email
create or replace function public.staff_set_role(p_email text, p_role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user auth.users; v_old text;
begin
  if not staff_can('team') then raise exception 'not-allowed'; end if;
  if p_role is null or p_role not in ('none', 'admin', 'health', 'nutrition', 'marketplace', 'finance', 'content', 'support') then
    raise exception 'invalid-role';
  end if;
  select * into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if not found then raise exception 'no-account'; end if;
  if v_user.id = auth.uid() then raise exception 'own-role'; end if;
  v_old := coalesce(v_user.raw_app_meta_data ->> 'role', 'none');
  if p_role = 'none' then
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role' where id = v_user.id;
  else
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', p_role) where id = v_user.id;
  end if;
  insert into staff_activity (staff_id, action, detail) values (auth.uid(), 'team.role', format('%s: %s → %s', v_user.email, v_old, p_role));
  return jsonb_build_object('email', v_user.email, 'role', p_role);
end $$;

revoke all on function public.staff_team() from public, anon;
revoke all on function public.staff_set_role(text, text) from public, anon;
grant execute on function public.staff_team() to authenticated;
grant execute on function public.staff_set_role(text, text) to authenticated;

-- Shows who is on the team now
select email, raw_app_meta_data ->> 'role' as role
from auth.users
where raw_app_meta_data ->> 'role' is not null;
