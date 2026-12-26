/**
 * "What's in my kitchen": which meals someone can cook with what they have.
 * Basics (salt, seasoning cube, cooking oil) are taken as there unless they say not.
 */
import { RECIPES } from '@/data/recipes'
import { isRecipeHidden } from '@/lib/catalog/catalog'
import { INGREDIENTS_BY_ID } from '@/data/ingredients'
import { hardRules, usesFood } from './preferences'

export const BASICS = ['salt', 'stock-cube', 'veg-oil', 'palm-oil']
export const EMPTY_KITCHEN = { items: [], custom: [], basics: true }

/** The ingredients a recipe needs that are not in the kitchen. */
export function missingFor(recipe, have) {
  return recipe.ingredients.filter((i) => !have.has(i.id)).map((i) => i.id)
}

export function haveSet(kitchen = EMPTY_KITCHEN) {
  return new Set([...(kitchen.items ?? []), ...(kitchen.basics === false ? [] : BASICS)])
}

/** Share of a recipe's ingredients (by count, the bulky ones counting double) already in the kitchen. */
export function coverage(recipe, have) {
  let got = 0
  let all = 0
  for (const i of recipe.ingredients) {
    const weight = i.aisle === 'pantry' ? 0.5 : (i.unit === 'g' && i.qty >= 60) || i.unit === '' ? 2 : 1
    all += weight
    if (have.has(i.id)) got += weight
  }
  return all ? got / all : 0
}

/**
 * Meals to cook from the kitchen, best first: ones needing nothing more, then ones
 * missing a single item, then two. Respects foods the member leaves out.
 */
export function mealsFromKitchen(kitchen, settings = {}, { maxMissing = 2, limit = 24 } = {}) {
  if (!kitchen?.items?.length) return []
  const have = haveSet(kitchen)
  const { groups, foods } = hardRules(settings)
  return (
    RECIPES.filter((r) => !isRecipeHidden(r.id) && !r.contains.some((c) => groups.has(c)) && !usesFood(r, foods))
      .map((r) => {
        const missing = missingFor(r, have)
        return { recipe: r, missing, cover: coverage(r, have) }
      })
      // It must use at least one food they listed, not just the basics
      .filter((x) => x.missing.length <= maxMissing && x.cover >= 0.5 && x.recipe.ingredients.some((i) => kitchen.items.includes(i.id)))
      .sort((a, b) => a.missing.length - b.missing.length || b.cover - a.cover)
      .slice(0, limit)
  )
}

/** Kitchen items grouped for picking: [{ group, items: [ingredient] }]. */
const GROUPS = [
  [
    'staples',
    (i) => i.aisle === 'grains' || ['yam', 'water-yam', 'cocoyam', 'sweet-potato', 'irish-potato', 'plantain-unripe', 'plantain-ripe', 'corn'].includes(i.id),
  ],
  [
    'beans',
    (i) =>
      [
        'beans-brown',
        'beans-white',
        'bambara',
        'ukwa',
        'groundnuts',
        'groundnut-paste',
        'kuli-kuli',
        'cashews',
        'tigernuts',
        'egusi',
        'ogbono',
        'ugba',
        'soy-milk',
      ].includes(i.id),
  ],
  ['protein', (i) => i.aisle === 'protein' || i.aisle === 'dairy'],
  ['vegetables', (i) => i.aisle === 'produce' && i.veg],
  [
    'fruit',
    (i) =>
      [
        'banana',
        'orange',
        'pawpaw',
        'watermelon',
        'pineapple',
        'mango',
        'guava',
        'agbalumo',
        'avocado',
        'ube',
        'coconut',
        'coconut-water',
        'dates',
        'lemon',
      ].includes(i.id),
  ],
  ['seasoning', () => true],
]
export function kitchenGroups(ingredients) {
  const used = new Set()
  return GROUPS.map(([group, test]) => {
    const items = ingredients.filter((i) => !used.has(i.id) && test(i))
    items.forEach((i) => used.add(i.id))
    return { group, items }
  }).filter((g) => g.items.length)
}

export const ingredient = (id) => INGREDIENTS_BY_ID[id]
