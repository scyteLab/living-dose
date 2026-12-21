-- v0.45: the owner's admin pages (Staff → Shop catalogue and Recipes).
--
-- 1. Brings the server's product list up to date with every product in the app.
--    Products added in v0.38 (new ingredients and meal packs) weren't on the
--    server yet, so they couldn't be bought. Existing products aren't changed.
-- 2. Lets staff change a product's name, size, price and availability, hide it,
--    change the delivery fee, and hide recipes. Every change is written to the
--    staff activity log.
-- Safe to run more than once.

-- ---------------------------------------------------------------- products
alter table public.products add column if not exists hidden boolean not null default false;

insert into public.products (id, name, unit, price, active) values
  ('ugu', 'Ugu leaves', '250 g bunch', 800, true),
  ('spinach', 'Spinach (efo tete)', '250 g bunch', 700, true),
  ('waterleaf', 'Waterleaf', '250 g bunch', 700, true),
  ('scent-leaves', 'Scent leaves', 'Small bunch', 400, true),
  ('garden-eggs', 'Garden eggs', '6 pieces', 600, true),
  ('plantain', 'Unripe plantain', 'Bunch of 4', 2500, true),
  ('tomatoes', 'Tomatoes', '1 kg', 2200, true),
  ('pepper-mix', 'Tatashe and scotch bonnet mix', '500 g', 1800, true),
  ('onions', 'Onions', '1 kg', 1500, true),
  ('carrots', 'Carrots', '500 g', 1000, true),
  ('okra', 'Okra', '500 g', 1200, true),
  ('sweet-potato', 'Sweet potato', '1 kg', 1500, true),
  ('yam', 'Yam', 'Medium tuber, about 2 kg', 4500, true),
  ('lettuce-cucumber', 'Lettuce and cucumber pack', '1 lettuce, 2 cucumbers', 1300, true),
  ('oranges', 'Oranges', '6 pieces', 1500, true),
  ('bananas', 'Bananas', 'Bunch of about 8', 1500, true),
  ('pawpaw', 'Pawpaw', '1 medium', 1200, true),
  ('avocado', 'Avocados', '2 pieces', 1600, true),
  ('watermelon', 'Watermelon', '1 small', 2500, true),
  ('green-beans', 'Green beans', '500 g', 1400, true),
  ('stir-fry-mix', 'Stir-fry vegetable mix', '500 g of cabbage, carrot and green pepper', 1600, true),
  ('corn', 'Fresh corn', '4 cobs', 1200, true),
  ('coconut', 'Coconut', '1 whole', 900, true),
  ('ofada-rice', 'Ofada rice', '1 kg', 3500, true),
  ('brown-rice', 'Brown rice', '1 kg', 3800, true),
  ('brown-beans', 'Brown beans (oloyin)', '1 kg', 3200, true),
  ('oats', 'Rolled oats', '500 g', 2800, true),
  ('wholewheat-bread', 'Whole-wheat bread', '1 loaf', 2000, true),
  ('wheat-meal', 'Wheat meal', '1 kg', 2600, true),
  ('garri', 'Garri (yellow)', '1 kg', 1500, true),
  ('yam-flour', 'Yam flour (elubo)', '1 kg', 3000, true),
  ('pap', 'Pap (ogi)', '1 kg wet paste', 1500, true),
  ('fish-croaker', 'Fresh croaker fish', '1 kg, cleaned', 7000, true),
  ('chicken', 'Chicken, skinless', '1 kg', 6500, true),
  ('eggs', 'Eggs', 'Tray of 12', 2800, true),
  ('crayfish', 'Ground crayfish', '100 g', 1500, true),
  ('prawns', 'Prawns, peeled', '500 g', 8500, true),
  ('beef', 'Lean beef', '1 kg', 8000, true),
  ('pork', 'Lean pork', '1 kg', 7000, true),
  ('palm-oil', 'Palm oil', '1 litre', 3000, true),
  ('groundnuts', 'Roasted groundnuts, unsalted', '250 g', 1200, true),
  ('egusi', 'Ground egusi', '250 g', 2000, true),
  ('veg-oil', 'Vegetable oil', '1 litre', 3200, true),
  ('olive-oil', 'Olive oil', '500 ml', 6500, true),
  ('pepper-soup-spice', 'Pepper soup spice', '100 g', 1200, true),
  ('groundnut-paste', 'Groundnut paste', '250 g', 1800, true),
  ('cashews', 'Cashew nuts, unsalted', '250 g', 3500, true),
  ('tiger-nuts', 'Tiger nuts', '250 g', 1500, true),
  ('dates', 'Dates', '250 g', 2000, true),
  ('milk', 'Milk', '1 litre', 2200, true),
  ('yoghurt', 'Plain yoghurt', '500 g', 2500, true),
  ('ewedu', 'Ewedu leaves', '250 g bunch', 600, true),
  ('bitterleaf', 'Bitterleaf, washed', '250 g', 900, true),
  ('oha', 'Oha leaves', '200 g bunch', 900, true),
  ('afang', 'Afang (okazi) leaves, sliced', '200 g', 1000, true),
  ('moringa', 'Moringa (zogale) leaves', '250 g', 600, true),
  ('soup-herbs', 'Soup herbs: uziza and utazi', 'Small bunch of each', 700, true),
  ('cucumbers', 'Cucumbers', '4 pieces', 800, true),
  ('pumpkin', 'Pumpkin (elegede)', '1 kg', 1200, true),
  ('ginger-garlic', 'Ginger and garlic', '250 g of each', 1200, true),
  ('lemons', 'Lemons', '6 pieces', 900, true),
  ('irish-potatoes', 'Irish potatoes', '1 kg', 2000, true),
  ('ripe-plantain', 'Ripe plantain', 'Bunch of 4', 2500, true),
  ('cocoyam', 'Cocoyam', '1 kg', 1500, true),
  ('water-yam', 'Water yam (ewura)', '1 kg', 1800, true),
  ('pineapple', 'Pineapple', '1 medium', 1200, true),
  ('mangoes', 'Mangoes', '4 pieces', 1200, true),
  ('guavas', 'Guavas', '6 pieces', 900, true),
  ('agbalumo', 'Agbalumo (African star apple)', '10 pieces', 1000, true),
  ('ube', 'Ube (African pear)', '500 g', 1500, true),
  ('coconut-water', 'Fresh coconut water', '1 litre', 1500, true),
  ('parboiled-rice', 'Parboiled rice', '1 kg', 2200, true),
  ('white-beans', 'White beans (black-eyed)', '1 kg', 3000, true),
  ('bambara', 'Bambara nut flour (okpa)', '1 kg', 3500, true),
  ('millet', 'Millet (gero) flour', '1 kg', 2000, true),
  ('fonio', 'Acha (fonio)', '1 kg', 4000, true),
  ('maize-flour', 'Maize flour (tuwo masara)', '1 kg', 1500, true),
  ('plantain-flour', 'Unripe plantain flour', '1 kg', 3500, true),
  ('fufu', 'Cassava fufu (akpu)', '1 kg', 1500, true),
  ('starch', 'Cassava starch (usi)', '500 g', 1500, true),
  ('abacha', 'Abacha (dried cassava shreds)', '500 g', 1500, true),
  ('ukwa', 'African breadfruit (ukwa), dehulled', '500 g', 3000, true),
  ('tom-brown', 'Tom brown mix', '1 kg', 3000, true),
  ('wholewheat-wraps', 'Whole-wheat wraps', 'Pack of 8', 2800, true),
  ('wholewheat-spaghetti', 'Whole-wheat spaghetti', '500 g', 1800, true),
  ('popcorn', 'Popcorn kernels', '500 g', 1200, true),
  ('catfish', 'Fresh catfish', '1 kg, cleaned and cut', 6000, true),
  ('dried-fish', 'Smoked fish', '250 g', 3500, true),
  ('sardines', 'Sardines in water', '4 tins', 3200, true),
  ('periwinkle', 'Periwinkle, shelled', '250 g', 2500, true),
  ('goat-meat', 'Goat meat', '1 kg', 9000, true),
  ('soy-milk', 'Soya milk, unsweetened', '1 litre', 1800, true),
  ('coconut-milk', 'Coconut milk', '400 ml', 1800, true),
  ('palm-fruit', 'Palm fruit concentrate (banga)', '800 g', 2500, true),
  ('ogbono', 'Ground ogbono', '250 g', 2500, true),
  ('ugba', 'Ugba (sliced oil bean)', '250 g', 1500, true),
  ('kuli-kuli', 'Kuli-kuli', '250 g', 1200, true),
  ('soup-seasonings', 'Native seasonings: iru, ogiri and kuka', '3 small packs', 2000, true),
  ('zobo-leaves', 'Zobo leaves', '250 g', 1000, true),
  ('suya-spice', 'Suya spice (yaji)', '100 g', 1200, true),
  ('seasoning-salt', 'Seasoning cubes and iodised salt', 'Box of cubes and 500 g salt', 1500, true),
  ('pack-diabetic', 'Blood-sugar friendly lunch pack', '5 lunches', 22500, true),
  ('pack-heart', 'Heart-healthy dinner pack', '5 dinners', 21000, true),
  ('pack-pregnancy', 'Pregnancy nourish pack', '5 meals', 23000, true),
  ('pack-soups', 'Naija soups week pack', '5 soups with swallow', 26500, true),
  ('pack-north', 'Northern favourites pack', '5 lunches', 22000, true),
  ('pack-light-dinners', 'Light dinners pack (no swallow)', '5 dinners', 21500, true),
  ('pack-breakfast', 'Healthy breakfast pack', '5 breakfasts', 15000, true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- recipes
create table if not exists public.recipe_settings (
  id          text primary key,
  hidden      boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
alter table public.recipe_settings enable row level security;
drop policy if exists "Recipe settings: anyone can read" on public.recipe_settings;
create policy "Recipe settings: anyone can read" on public.recipe_settings for select using (true);
grant select on public.recipe_settings to anon, authenticated;

-- ---------------------------------------------------------------- staff changes
-- A product: a hidden product is never on sale, whatever its availability.
create or replace function public.staff_update_product(p_id text, p_name text, p_unit text, p_price integer, p_active boolean, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_old products; v_changes text[] := '{}';
begin
  if not is_staff() then raise exception 'not-allowed'; end if;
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
  if not is_staff() then raise exception 'not-allowed'; end if;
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
  if not is_staff() then raise exception 'not-allowed'; end if;
  if p_id is null or p_id !~ '^[a-z0-9-]{2,80}$' then raise exception 'invalid-recipe'; end if;
  insert into recipe_settings (id, hidden, updated_at, updated_by) values (p_id, coalesce(p_hidden, false), now(), auth.uid())
  on conflict (id) do update set hidden = excluded.hidden, updated_at = now(), updated_by = auth.uid();
  insert into staff_activity (staff_id, action, detail)
  values (auth.uid(), 'recipe.visibility', p_id || case when p_hidden then ': hidden' else ': shown' end);
end $$;

revoke all on function public.staff_update_product(text, text, text, integer, boolean, boolean) from public, anon;
revoke all on function public.staff_update_shop_settings(integer, integer) from public, anon;
revoke all on function public.staff_set_recipe_hidden(text, boolean) from public, anon;
grant execute on function public.staff_update_product(text, text, text, integer, boolean, boolean) to authenticated;
grant execute on function public.staff_update_shop_settings(integer, integer) to authenticated;
grant execute on function public.staff_set_recipe_hidden(text, boolean) to authenticated;
