/**
 * About how much a week's shopping costs at Living Dose shop prices, counting whole
 * packs as you'd buy them (pantry items like oil and salt by the share used, since a
 * pack lasts for weeks). Items already in the kitchen cost nothing.
 * Shop prices are placeholders until launch, so this is an estimate.
 */
import { PRODUCTS } from '@/data/products'
import { INGREDIENTS_BY_ID } from '@/data/ingredients'
import { isForSale } from '@/lib/catalog/catalog'
import { RECIPES_BY_ID } from '@/data/recipes'

/** What one pack holds: { grams } or { count }, or null when it can't be read. */
export function packSize(unit = '') {
  const u = unit.toLowerCase()
  const metric = u.match(/(\d+(?:\.\d+)?)\s*(kg|g|litre|l|ml)\b/)
  if (metric) {
    const n = Number(metric[1])
    return { grams: { kg: 1000, g: 1, litre: 1000, l: 1000, ml: 1 }[metric[2]] * n }
  }
  const count = u.match(/(?:of|^)\s*(?:about\s*)?(\d+)/) ?? u.match(/^(\d+)\s/)
  return count ? { count: Number(count[1]) } : null
}

/** Total needed of each ingredient for the week: { id: { grams, count } }. */
export function weekNeeds(days, household = 1) {
  const need = {}
  for (const day of days)
    for (const meal of Object.values(day.meals)) {
      if (!meal) continue
      const r = RECIPES_BY_ID[meal.recipeId]
      if (!r) continue
      for (const i of r.ingredients) {
        const ing = INGREDIENTS_BY_ID[i.id]
        const amount = i.qty * meal.portion * household
        need[i.id] ??= { grams: 0, count: 0 }
        if (i.unit === '') {
          need[i.id].count += amount
          need[i.id].grams += amount * (ing?.pieceG ?? 0)
        } else need[i.id].grams += amount * (i.unit === 'ml' && i.id.includes('oil') ? 0.92 : 1)
      }
    }
  return need
}

/** Naira for the week, rounded to ₦500, and how many foods had no price. */
export function weekCost(days, household = 1, have = new Set()) {
  let total = 0
  let unpriced = 0
  for (const [id, need] of Object.entries(weekNeeds(days, household))) {
    if (have.has(id)) continue
    const product = PRODUCTS.find((p) => isForSale(p) && p.ingredientIds.includes(id) && p.category !== 'packs')
    if (!product) {
      unpriced++
      continue
    }
    const size = packSize(product.unit)
    const share = (product.ingredientIds.length > 1 ? 1 / product.ingredientIds.length : 1) * product.price
    let packs = 1
    if (size?.grams && need.grams) packs = need.grams / size.grams
    else if (size?.count && need.count) packs = need.count / size.count
    const pantry = INGREDIENTS_BY_ID[id]?.aisle === 'pantry'
    total += (pantry ? Math.max(0.1, packs) : Math.max(1, Math.ceil(packs - 0.05))) * share
  }
  return { naira: Math.round(total / 500) * 500, unpriced }
}
