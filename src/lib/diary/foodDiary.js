/**
 * Food diary: everything eaten and drunk in a day, and a weekly report.
 *
 * A day brings together two sources:
 *  - meal-plan meals the member ticked as eaten, and
 *  - diary entries: food and drinks searched and added, or logged with Snap your plate.
 */
import { FOODS_BY_ID } from '@/data/foods'
import { RECIPES_BY_ID } from '@/data/recipes'
import { lookup } from '@/lib/scan/diary'
import { addDays, toIso, weekStartOf } from '@/lib/mealPlan/storage'
import { buildWeekPlan } from '@/lib/mealPlan/week'

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'drink']
const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'salt', 'veg']

const zero = () => Object.fromEntries(NUTRIENTS.map((k) => [k, 0]))
const dayIndexIn = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}
const dateOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** A sugary drink: a drink with 15 g or more of carbohydrate a serving. */
export const isSugaryDrink = (food) => food?.group === 'drink' && food.carbs >= 15

/** Meal-plan meals ticked as eaten on a day, with their nutrition. */
export function planMealsOn(iso, { seed, store, targets }) {
  const weekStart = weekStartOf(dateOf(iso))
  const week = store.weeks?.[weekStart]
  if (!week?.eaten) return []
  const d = dayIndexIn(iso)
  const eatenSlots = Object.entries(week.eaten)
    .filter(([k, v]) => v && k.startsWith(`${d}.`))
    .map(([k]) => k.split('.')[1])
  if (!eatenSlots.length) return []
  const plan = buildWeekPlan({ seed, weekStart, settings: store.settings, targets, week })
  return eatenSlots
    .map((slot) => {
      const meal = plan.days[d]?.meals[slot]
      const recipe = meal && RECIPES_BY_ID[meal.recipeId]
      if (!recipe) return null
      return {
        kind: 'plan',
        key: `plan-${slot}`,
        slot: slot === 'snack' ? 'snack' : slot,
        name: recipe.name,
        recipeId: recipe.id,
        portion: meal.portion ?? 1,
        food: recipe,
      }
    })
    .filter(Boolean)
}

/** Diary rows for a day: one per item, so each can be changed or removed. */
export function diaryRowsOn(iso, entries) {
  const rows = []
  for (const e of entries) {
    if (e.date !== iso) continue
    e.items.forEach((item, i) => {
      const food = lookup(item)
      if (!food) return
      const slot = food.group === 'drink' && e.manual ? 'drink' : e.slot
      rows.push({
        kind: 'diary',
        key: `${e.id}-${i}`,
        entryId: e.id,
        index: i,
        slot,
        name: food.name,
        portion: item.portion,
        food,
        snapped: Boolean(e.photo || item.source === 'ai'),
      })
    })
  }
  return rows
}

export function sumRows(rows) {
  const sum = zero()
  for (const r of rows) for (const k of NUTRIENTS) sum[k] += (r.food[k] ?? 0) * r.portion
  return {
    kcal: Math.round(sum.kcal),
    protein: Math.round(sum.protein),
    carbs: Math.round(sum.carbs),
    fat: Math.round(sum.fat),
    fibre: Math.round(sum.fibre),
    salt: Math.round(sum.salt * 10) / 10,
    veg: Math.round(sum.veg * 2) / 2,
  }
}

/** Everything for one day, grouped by meal. */
export function dayLog(iso, { entries, seed, store, targets }) {
  const rows = [...planMealsOn(iso, { seed, store, targets }), ...diaryRowsOn(iso, entries)]
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, rows.filter((r) => r.slot === s)]))
  return { date: iso, rows, bySlot, totals: sumRows(rows), sugaryDrinks: rows.filter((r) => isSugaryDrink(r.food)).length }
}

/** The last 7 days (oldest first), ending today. */
export function lastSevenDays(today = new Date()) {
  const end = toIso(today)
  return Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))
}

/**
 * Weekly report: averages over the days something was logged, plus simple,
 * kind tips. Days with nothing logged don't pull the averages down.
 */
export function weekReport(days, targets) {
  const logged = days.filter((d) => d.rows.length > 0)
  const n = logged.length
  const avg = zero()
  for (const d of logged) for (const k of NUTRIENTS) avg[k] += d.totals[k] / Math.max(n, 1)
  const average = {
    kcal: Math.round(avg.kcal),
    protein: Math.round(avg.protein),
    fibre: Math.round(avg.fibre),
    salt: Math.round(avg.salt * 10) / 10,
    veg: Math.round(avg.veg * 2) / 2,
  }

  const counts = {}
  for (const d of logged) for (const r of d.rows) if (r.food.kcal > 0) counts[r.name] = (counts[r.name] ?? 0) + 1
  const topFoods = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }))

  const sugaryDrinks = logged.reduce((s, d) => s + d.sugaryDrinks, 0)
  const saltyDays = logged.filter((d) => d.totals.salt > (targets.saltMax ?? 5)).length

  const tips = []
  if (n < 4) tips.push('logMore')
  if (sugaryDrinks >= 3) tips.push('sugaryDrinks')
  if (saltyDays >= 2) tips.push('salt')
  if (n >= 2 && average.veg < 3) tips.push('veg')
  if (n >= 2 && targets.fibre && average.fibre < targets.fibre * 0.7) tips.push('fibre')
  if (n >= 3 && average.kcal > targets.kcal * 1.15) tips.push('kcalHigh')
  if (n >= 3 && average.kcal < targets.kcal * 0.6) tips.push('kcalLow')
  if (n >= 4 && tips.length === 0) tips.push('great')

  return {
    daysLogged: n,
    average,
    perDay: days.map((d) => ({ date: d.date, kcal: d.totals.kcal, logged: d.rows.length > 0 })),
    topFoods,
    sugaryDrinks,
    saltyDays,
    tips,
  }
}

/** Quick picks shown before the member types anything. */
export const QUICK_PICKS = {
  breakfast: ['pap-milk', 'akara', 'bread-white', 'boiled-egg', 'tea-sugar', 'cornflakes'],
  lunch: ['jollof-rice', 'eba', 'amala', 'efo-riro', 'egusi-soup', 'beans-porridge'],
  dinner: ['white-rice', 'tomato-stew', 'yam-boiled', 'okra-soup', 'pounded-yam', 'moi-moi'],
  snack: ['groundnuts', 'banana', 'orange', 'puff-puff', 'meat-pie', 'plantain-chips'],
  drink: ['water', 'soft-drink', 'malt', 'zobo-plain', 'fruit-juice', 'tea-plain'],
}

/** Foods added most recently, newest first, for "Add again". */
export function recentFoods(entries, limit = 6) {
  const seen = new Set()
  const out = []
  for (const e of [...entries].sort((a, b) => (a.time < b.time ? 1 : -1))) {
    for (const item of e.items) {
      if (item.source !== 'food' && item.source !== 'recipe') continue
      const k = `${item.source}:${item.id}`
      if (seen.has(k) || !(item.source === 'food' ? FOODS_BY_ID[item.id] : RECIPES_BY_ID[item.id])) continue
      seen.add(k)
      out.push({ source: item.source, id: item.id })
      if (out.length >= limit) return out
    }
  }
  return out
}
