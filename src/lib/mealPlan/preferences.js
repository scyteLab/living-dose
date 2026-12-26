/**
 * Health needs and personal food rules for the meal plan.
 *
 * Health needs a member picks in Plan settings add to what their health check
 * found. Some are hard rules (lactose → no dairy, gluten → no wheat), the rest
 * steer the choice of recipes (diabetes → lower glycaemic load, blood pressure
 * → less salt). This is general food guidance; a dietitian must review it.
 */
export const HEALTH_NEEDS = ['diabetes', 'bloodPressure', 'cholesterol', 'kidney', 'gout', 'ulcer', 'lactose', 'gluten', 'pregnancy']
/** Needs where a dietitian should plan with the member, so the settings show a note. */
export const NEEDS_DIETITIAN = ['kidney', 'pregnancy', 'diabetes']

/** Quick diet patterns that tick groups in "Foods to leave out". */
export const DIETS = {
  vegetarian: ['pork', 'beef', 'chicken', 'fish', 'shellfish'],
  vegan: ['pork', 'beef', 'chicken', 'fish', 'shellfish', 'egg', 'dairy'],
  noRedMeat: ['pork', 'beef'],
  pescatarian: ['pork', 'beef', 'chicken'],
}
export const AVOID_GROUPS = ['pork', 'beef', 'chicken', 'fish', 'shellfish', 'egg', 'dairy', 'nuts']

const GLUTEN = ['wheat-flour', 'wholewheat-bread', 'wholewheat-wrap', 'wholewheat-spaghetti']
const HOT = ['pepper-mix', 'suya-spice', 'pepper-soup-spice', 'uziza', 'utazi']
const GOUT_LIMIT = ['beef', 'goat', 'pork', 'prawns', 'periwinkle', 'sardines']

/** Is the diet pattern fully ticked? */
export const dietOn = (diet, avoid) => DIETS[diet].every((g) => avoid.includes(g))

/** Everything that must never appear: groups (contains) and single foods (ingredient ids). */
export function hardRules(settings) {
  const health = settings.health ?? []
  const groups = new Set(settings.avoid ?? [])
  const foods = new Set(settings.avoidFoods ?? [])
  if (health.includes('lactose')) groups.add('dairy')
  if (health.includes('gluten')) GLUTEN.forEach((id) => foods.add(id))
  return { groups, foods }
}

/** The health check's focus plus the needs picked in settings. */
export function focusWith(focus = {}, settings = {}) {
  const health = settings.health ?? []
  return {
    ...focus,
    diabetic: Boolean(focus.diabetic || health.includes('diabetes')),
    heart: Boolean(focus.heart || health.some((h) => ['bloodPressure', 'cholesterol', 'kidney'].includes(h))),
    pregnancy: Boolean(focus.pregnancy || health.includes('pregnancy')),
    kidney: health.includes('kidney'),
    gout: health.includes('gout'),
    ulcer: health.includes('ulcer'),
  }
}

/** Extra score for the softer health needs (negative = less often). */
export function healthScore(recipe, focus) {
  let s = 0
  const ids = recipe.ingredients.map((i) => i.id)
  if (focus.kidney) s -= (recipe.salt > 1.2 ? 2 : 0) + (recipe.protein > 30 ? 2 : 0)
  if (focus.gout) s -= ids.some((id) => GOUT_LIMIT.includes(id)) ? 3 : 0
  if (focus.ulcer) s -= ids.filter((id) => HOT.includes(id)).length * 1.5
  return s
}

export const usesFood = (recipe, foods) => recipe.ingredients.some((i) => foods.has(i.id))
