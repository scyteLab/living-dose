/**
 * One week's meal plan with the member's changes applied: meals kept from an
 * earlier shuffle and meals they swapped. Used by the Plan page and the food diary.
 */
import { RECIPES_BY_ID } from '@/data/recipes'
import { generatePlan, portionFor } from './generate'
import { addDays } from './storage'

const EMPTY_WEEK = { overrides: {}, eaten: {}, checked: {} }

export function buildWeekPlan({ seed, weekStart, settings, targets, week = EMPTY_WEEK }) {
  const base = generatePlan({ seed, weekStart, settings, targets, shuffle: week.shuffle ?? 0 })
  const days = base.days.map((day, d) => {
    const meals = { ...day.meals }
    for (const slot of Object.keys(meals)) {
      const keptId = week.kept?.[`${d}.${slot}`]
      if (keptId && RECIPES_BY_ID[keptId]) meals[slot] = { recipeId: keptId, portion: portionFor(RECIPES_BY_ID[keptId], slot, targets.kcal, settings.snacks) }
      const swapId = week.overrides?.[`${d}.${slot}`]
      if (swapId && RECIPES_BY_ID[swapId]) {
        meals[slot] = { recipeId: swapId, portion: portionFor(RECIPES_BY_ID[swapId], slot, targets.kcal, settings.snacks), swapped: true }
      }
    }
    return { date: addDays(weekStart, d), meals }
  })
  return { ...base, days }
}
