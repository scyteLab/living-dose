/**
 * Staff → Shop catalogue and Recipes: change prices, names, sizes, stock and
 * delivery fees, and hide recipes. With Supabase every change goes through a
 * checked server function that also writes the activity log (migration 0021).
 * In demo mode changes are kept in this browser.
 */
import { CATEGORIES, PRODUCTS } from '@/data/products'
import { shop } from '@/config/shop'
import { demoCatalog, originalOf, refreshCatalog, saveDemoCatalog } from '@/lib/catalog/catalog'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { logAction } from './api'

const remote = isSupabaseConfigured
const local = () => window.localStorage

export const LIMITS = { price: [0, 10_000_000], fee: [0, 100_000], threshold: [0, 10_000_000] }

/** Check an edit before saving. Returns an error key or null. */
export function checkProductEdit({ name, unit, price }) {
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) return 'name'
  if (typeof unit !== 'string' || !unit.trim() || unit.trim().length > 60) return 'unit'
  if (!Number.isInteger(price) || price < LIMITS.price[0] || price > LIMITS.price[1]) return 'price'
  return null
}

export function checkSettings({ deliveryFee, freeDeliveryFrom }) {
  if (!Number.isInteger(deliveryFee) || deliveryFee < LIMITS.fee[0] || deliveryFee > LIMITS.fee[1]) return 'fee'
  if (!Number.isInteger(freeDeliveryFrom) || freeDeliveryFrom < LIMITS.threshold[0] || freeDeliveryFrom > LIMITS.threshold[1]) return 'threshold'
  return null
}

/** Plain-words list of what changed, for the activity log in demo mode. */
export function describeChange(before, after) {
  const out = []
  if (after.name !== before.name) out.push(`name "${before.name}" → "${after.name}"`)
  if (after.unit !== before.unit) out.push(`size "${before.unit}" → "${after.unit}"`)
  if (after.price !== before.price) out.push(`price ₦${before.price} → ₦${after.price}`)
  if (after.hidden !== before.hidden) out.push(after.hidden ? 'hidden' : 'shown')
  if (!after.hidden && !before.hidden && after.available !== before.available) out.push(after.available ? 'back in stock' : 'out of stock')
  return out.join('; ')
}

/** Every product with its current values, for the admin table. */
export function adminProducts() {
  return PRODUCTS.map((p) => ({
    id: p.id,
    category: p.category,
    name: p.name,
    unit: p.unit,
    price: p.price,
    available: p.available !== false,
    hidden: Boolean(p.hidden),
    codePrice: originalOf(p.id)?.price,
    recipes: p.recipeIds?.length ?? 0,
  })).sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name))
}

export async function saveProduct(staff, before, after) {
  const clean = { name: after.name.trim(), unit: after.unit.trim(), price: after.price, available: after.available, hidden: after.hidden }
  const problem = checkProductEdit(clean)
  if (problem) throw Object.assign(new Error(problem), { kind: problem })
  if (remote) {
    unwrap(
      await supabase.rpc('staff_update_product', {
        p_id: before.id,
        p_name: clean.name,
        p_unit: clean.unit,
        p_price: clean.price,
        p_active: clean.available,
        p_hidden: clean.hidden,
      }),
    )
    await refreshCatalog()
    return
  }
  const d = demoCatalog()
  d.products[before.id] = { name: clean.name, unit: clean.unit, price: clean.price, active: clean.available && !clean.hidden, hidden: clean.hidden }
  saveDemoCatalog(d)
  const detail = describeChange(before, clean)
  if (detail) logAction(local(), staff, 'product.update', `${before.id}: ${detail}`)
}

export const currentSettings = () => ({ deliveryFee: shop.deliveryFee, freeDeliveryFrom: shop.freeDeliveryFrom })

export async function saveSettings(staff, settings) {
  const problem = checkSettings(settings)
  if (problem) throw Object.assign(new Error(problem), { kind: problem })
  const before = currentSettings()
  if (remote) {
    unwrap(await supabase.rpc('staff_update_shop_settings', { p_delivery_fee: settings.deliveryFee, p_free_delivery_from: settings.freeDeliveryFrom }))
    await refreshCatalog()
    return
  }
  const d = demoCatalog()
  d.settings = settings
  saveDemoCatalog(d)
  logAction(
    local(),
    staff,
    'shop.settings',
    `delivery ₦${before.deliveryFee} → ₦${settings.deliveryFee}; free from ₦${before.freeDeliveryFrom} → ₦${settings.freeDeliveryFrom}`,
  )
}

export async function setRecipeHidden(staff, recipeId, hidden) {
  if (remote) {
    unwrap(await supabase.rpc('staff_set_recipe_hidden', { p_id: recipeId, p_hidden: hidden }))
    await refreshCatalog()
    return
  }
  const d = demoCatalog()
  d.recipes[recipeId] = hidden
  saveDemoCatalog(d)
  logAction(local(), staff, 'recipe.visibility', `${recipeId}: ${hidden ? 'hidden' : 'shown'}`)
}
