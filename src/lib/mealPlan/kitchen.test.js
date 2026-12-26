import { describe, expect, it } from 'vitest'
import { RECIPES_BY_ID } from '@/data/recipes'
import { weekCost, packSize } from './cost'
import { matchFoods } from './foods'
import { DEFAULT_SETTINGS, generatePlan } from './generate'
import { coverage, haveSet, mealsFromKitchen } from './kitchen'
import { DIETS, dietOn, focusWith, hardRules } from './preferences'

const targets = { kcal: 2000, focus: {} }
const plan = (settings) => generatePlan({ seed: 'u1', weekStart: '2026-12-21', settings: { ...DEFAULT_SETTINGS, ...settings }, targets })
const ingredientsOf = (p) =>
  p.days.flatMap((d) => Object.values(d.meals).filter(Boolean)).flatMap((m) => RECIPES_BY_ID[m.recipeId].ingredients.map((i) => i.id))
const groupsOf = (p) => p.days.flatMap((d) => Object.values(d.meals).filter(Boolean)).flatMap((m) => RECIPES_BY_ID[m.recipeId].contains)

describe('finding foods by everyday names', () => {
  it('understands local names and plurals', () => {
    expect(matchFoods('eba')).toEqual(['garri'])
    expect(matchFoods('Iru')).toEqual(['locust-beans'])
    expect(matchFoods('tomatoes')).toContain('tomato')
    expect(matchFoods('okro')).toEqual(['okra'])
    expect(matchFoods('beans')).toEqual(['beans-brown', 'beans-white'])
    expect(matchFoods('garden egg')[0]).toBe('garden-egg')
    expect(matchFoods('snail')).toEqual([])
  })
})

describe('leaving foods out', () => {
  it('never includes a single food the member added', () => {
    const p = plan({ avoidFoods: ['okra', 'garden-egg'] })
    expect(ingredientsOf(p)).not.toContain('okra')
    expect(ingredientsOf(p)).not.toContain('garden-egg')
  })
  it('health needs add hard rules: lactose → no dairy, gluten → no wheat', () => {
    const p = plan({ health: ['lactose', 'gluten'] })
    expect(groupsOf(p)).not.toContain('dairy')
    expect(ingredientsOf(p)).not.toContain('wholewheat-bread')
    expect([...hardRules({ health: ['lactose'] }).groups]).toEqual(['dairy'])
  })
  it('diet patterns tick the right groups', () => {
    expect(dietOn('vegetarian', DIETS.vegan)).toBe(true)
    expect(dietOn('vegan', DIETS.vegetarian)).toBe(false)
    const p = plan({ avoid: DIETS.vegan })
    expect(groupsOf(p).filter((g) => DIETS.vegan.includes(g))).toEqual([])
  })
  it('health needs steer the focus', () => {
    expect(focusWith({}, { health: ['bloodPressure'] }).heart).toBe(true)
    expect(focusWith({}, { health: ['diabetes'] }).diabetic).toBe(true)
    expect(focusWith({ heart: true }, { health: [] }).heart).toBe(true)
  })
  it('gout means fewer meals with red meat and shellfish', () => {
    const count = (p) => ingredientsOf(p).filter((id) => ['beef', 'goat', 'pork', 'prawns', 'periwinkle'].includes(id)).length
    expect(count(plan({ health: ['gout'] }))).toBeLessThan(Math.max(1, count(plan({}))))
  })
})

describe("what's in my kitchen", () => {
  const kitchen = { items: ['beans-brown', 'plantain-ripe', 'onion', 'pepper-mix', 'tomato', 'garri', 'egg', 'rice'], basics: true }
  it('finds meals to cook, fewest missing items first', () => {
    const meals = mealsFromKitchen(kitchen)
    expect(meals.length).toBeGreaterThan(0)
    expect(meals[0].missing.length).toBeLessThanOrEqual(meals.at(-1).missing.length)
    expect(meals.every((m) => m.missing.length <= 2)).toBe(true)
  })
  it('never suggests a meal just because the basics are there', () => {
    const meals = mealsFromKitchen({ items: ['egg'], basics: true })
    expect(meals.every((m) => m.recipe.ingredients.some((i) => i.id === 'egg'))).toBe(true)
  })
  it('respects foods left out', () => {
    const meals = mealsFromKitchen(kitchen, { avoid: ['egg'] })
    expect(meals.some((m) => m.recipe.contains.includes('egg'))).toBe(false)
  })
  it('building the week around the kitchen uses more of what they have', () => {
    const have = haveSet(kitchen)
    const avg = (p) => {
      const meals = p.days.flatMap((d) => Object.values(d.meals).filter(Boolean))
      return meals.reduce((s, m) => s + coverage(RECIPES_BY_ID[m.recipeId], have), 0) / meals.length
    }
    expect(avg(plan({ kitchen }))).toBeGreaterThan(avg(plan({})) + 0.1)
  })
})

describe('weekly cost', () => {
  it('reads pack sizes', () => {
    expect(packSize('1 kg')).toEqual({ grams: 1000 })
    expect(packSize('250 g bunch')).toEqual({ grams: 250 })
    expect(packSize('Tray of 12')).toEqual({ count: 12 })
    expect(packSize('6 pieces')).toEqual({ count: 6 })
    expect(packSize('1 loaf')).toEqual({ count: 1 })
  })
  it('lower cost plans cost less, bigger households more, kitchen items nothing', () => {
    const low = weekCost(plan({ budget: 'low' }).days).naira
    const flexible = weekCost(plan({ budget: 'flexible' }).days).naira
    expect(low).toBeGreaterThan(0)
    expect(low).toBeLessThan(flexible)
    expect(weekCost(plan({}).days, 4).naira).toBeGreaterThan(weekCost(plan({}).days, 1).naira)
    const p = plan({})
    expect(weekCost(p.days, 1, new Set(ingredientsOf(p))).naira).toBe(0)
  })
})
