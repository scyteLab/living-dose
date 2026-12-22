/**
 * The live catalogue: prices, names, sizes and stock set by staff in the admin
 * pages, laid over the product list in src/data/products.js.
 *
 * With Supabase, the products, shop_settings and recipe_settings tables are the
 * source of truth (the server charges these prices). The last copy is kept on the
 * device so the right prices show straight away on the next visit.
 * In demo mode, staff changes are kept in this browser.
 */
import { useSyncExternalStore } from 'react'
import { shop } from '@/config/shop'
import { PRODUCTS, PRODUCTS_BY_ID } from '@/data/products'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

const remote = isSupabaseConfigured
const CACHE_KEY = 'ld.catalog.v1'
export const DEMO_KEY = 'ld.catalog.demo'

// What the code ships with, so changes can always be worked out from scratch
const ORIGINAL = Object.fromEntries(PRODUCTS.map((p) => [p.id, { name: p.name, unit: p.unit, price: p.price }]))
const ORIGINAL_SHOP = { deliveryFee: shop.deliveryFee, freeDeliveryFrom: shop.freeDeliveryFrom }

let hiddenRecipes = new Set()
let version = 0
const listeners = new Set()

/** On sale: not hidden and in stock. */
export const isForSale = (product) => Boolean(product) && product.available !== false && !product.hidden
export const isRecipeHidden = (id) => hiddenRecipes.has(id)
export const isRecipeVisible = (recipe) => !hiddenRecipes.has(recipe.id)

/**
 * Apply a catalogue: { products: [{ id, name, unit, price, active, hidden }], settings: { deliveryFee, freeDeliveryFrom }, hiddenRecipes: [id] }
 * `complete` means the list is the whole server catalogue, so anything missing from it can't be bought.
 */
export function applyCatalog(data, { complete = false } = {}) {
  const rows = Object.fromEntries((data?.products ?? []).map((r) => [r.id, r]))
  for (const p of PRODUCTS) {
    const base = ORIGINAL[p.id]
    const row = rows[p.id]
    p.name = row?.name ?? base.name
    p.unit = row?.unit ?? base.unit
    p.price = Number.isFinite(row?.price) ? row.price : base.price
    p.hidden = Boolean(row?.hidden)
    p.available = row ? Boolean(row.active) && !row.hidden : !complete
  }
  shop.deliveryFee = data?.settings?.deliveryFee ?? ORIGINAL_SHOP.deliveryFee
  shop.freeDeliveryFrom = data?.settings?.freeDeliveryFrom ?? ORIGINAL_SHOP.freeDeliveryFrom
  hiddenRecipes = new Set(data?.hiddenRecipes ?? [])
  version++
  for (const fn of listeners) fn()
}

const read = (key) => {
  try {
    return JSON.parse(window.localStorage.getItem(key))
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked */
  }
}

// ---------- Demo mode: staff edits kept in this browser ----------
export function demoCatalog() {
  return read(DEMO_KEY) ?? { products: {}, settings: null, recipes: {} }
}
function demoAsCatalog(d) {
  return {
    products: Object.entries(d.products).map(([id, r]) => ({ id, ...r })),
    settings: d.settings,
    hiddenRecipes: Object.entries(d.recipes)
      .filter(([, hidden]) => hidden)
      .map(([id]) => id),
  }
}
export function saveDemoCatalog(d) {
  write(DEMO_KEY, d)
  applyCatalog(demoAsCatalog(d))
}

/** Fetch the latest catalogue from the server (or demo storage) and apply it. */
export async function refreshCatalog() {
  if (!remote) {
    applyCatalog(demoAsCatalog(demoCatalog()))
    return
  }
  const [products, settings, recipes] = await Promise.all([
    supabase.from('products').select('id, name, unit, price, active, hidden'),
    supabase.from('shop_settings').select('delivery_fee, free_delivery_from').eq('id', 1).maybeSingle(),
    supabase.from('recipe_settings').select('id, hidden').eq('hidden', true),
  ])
  if (products.error) {
    // Before migration 0021 the hidden column doesn't exist: read without it
    const fallback = await supabase.from('products').select('id, name, unit, price, active')
    if (fallback.error) return
    products.data = fallback.data
  }
  const data = {
    products: products.data,
    settings: settings.data ? { deliveryFee: settings.data.delivery_fee, freeDeliveryFrom: settings.data.free_delivery_from } : null,
    hiddenRecipes: recipes.error ? [] : recipes.data.map((r) => r.id),
  }
  write(CACHE_KEY, data)
  applyCatalog(data, { complete: true })
}

/** Called once at start-up: the last known catalogue now, the latest one shortly after. */
export function startCatalog() {
  const cached = remote ? read(CACHE_KEY) : null
  if (cached) applyCatalog(cached, { complete: true })
  refreshCatalog().catch(() => {})
}

/** Tell open pages that shared data changed (also used when the professionals directory loads). */
export function catalogChanged() {
  version++
  for (const fn of listeners) fn()
}

const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
/** Re-render when the catalogue changes. */
export const useCatalogVersion = () => useSyncExternalStore(subscribe, () => version)

export const originalOf = (id) => ORIGINAL[id]
export const productById = (id) => PRODUCTS_BY_ID[id]
