/**
 * Family profiles (owner's document, section 7a): the people a member looks after,
 * e.g. a parent managing a child's nutrition, or a caregiver supporting an elderly parent.
 * The people themselves come from Account → Household (ld.household.<user>);
 * what's recorded for them lives here (ld.familycare.<user>), private to the member
 * and synced to their own account only (kind 'familyCare', migration 0025).
 *
 * The guidance is general and based on WHO/FAO energy and nutrient estimates.
 * As with the recipes, a registered dietitian must review it before launch.
 */
import { RECIPES } from '@/data/recipes'
import { isRecipeHidden } from '@/lib/catalog/catalog'

const KEY = (userId) => `ld.familycare.${userId}`
export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack']
export const WATER_CUPS_MAX = 12

/** Age bands with daily guidance. kcal and water ranges; protein in grams; cups of 250 ml. */
export const BANDS = {
  baby: { kcal: null, protein: null, water: null, focus: ['breastfeeding', 'healthWorker'] },
  toddler: { kcal: [1000, 1300], protein: 13, water: [4, 5], focus: ['iron', 'vitaminA', 'noSalt', 'noSugaryDrinks', 'choking'] },
  child: { kcal: [1200, 1600], protein: 19, water: [5, 7], focus: ['iron', 'calcium', 'vegFruit', 'breakfast', 'noSugaryDrinks'] },
  preteen: { kcal: [1600, 2200], protein: 34, water: [7, 8], focus: ['calcium', 'iron', 'vegFruit', 'breakfast', 'snacks'] },
  teen: { kcal: [2000, 2800], protein: 50, water: [8, 10], focus: ['iron', 'calcium', 'breakfast', 'snacks', 'activity'] },
  adult: { kcal: [1800, 2500], protein: 55, water: [8, 10], focus: ['vegFruit', 'lessSalt', 'wholeGrains', 'activity'] },
  older: { kcal: [1600, 2200], protein: 65, water: [7, 8], focus: ['protein', 'calcium', 'fibre', 'lessSalt', 'drinkOften', 'softFoods'] },
}

/** Which band applies: from the birth year when given, otherwise from the household age group. */
export function bandFor(member, birthYear, now = new Date()) {
  const year = Number(birthYear)
  if (year >= 1900 && year <= now.getFullYear()) {
    const age = now.getFullYear() - year
    if (age < 1) return 'baby'
    if (age <= 3) return 'toddler'
    if (age <= 8) return 'child'
    if (age <= 12) return 'preteen'
    if (age <= 17) return 'teen'
    if (age < 65) return 'adult'
    return 'older'
  }
  return { child: 'child', teen: 'teen', adult: 'adult', older: 'older' }[member?.ageGroup] ?? 'adult'
}

/** Recipe tags that suit each band best (others still count). */
const PREFER = {
  toddler: ['protein'],
  child: ['protein'],
  preteen: ['protein'],
  teen: ['protein'],
  adult: ['heart', 'diabetic'],
  older: ['heart', 'diabetic', 'protein'],
}

/**
 * A few recipes that suit this person: nothing they must avoid, a sensible size for
 * their age, best fits first. Two per meal. None for babies.
 */
export function recipesFor(band, avoid = [], perMeal = 2) {
  if (band === 'baby') return []
  const prefer = PREFER[band] ?? []
  const small = ['toddler', 'child'].includes(band)
  const fits = RECIPES.filter((r) => !isRecipeHidden(r.id) && !(r.contains ?? []).some((c) => avoid.includes(c)))
  const score = (r) => prefer.filter((t) => r.tags.includes(t)).length * 3 + (r.veg ?? 0) + (small && r.kcal > 600 ? -4 : 0) + (r.cost === 1 ? 1 : 0)
  return SLOTS.flatMap((meal) =>
    fits
      .filter((r) => r.meal === meal)
      .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
      .slice(0, meal === 'snack' ? 1 : perMeal),
  )
}

// ---------------------------------------------------------------- what's recorded

export function loadCare(userId, storage = window.localStorage) {
  try {
    const data = JSON.parse(storage.getItem(KEY(userId)))
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {}
  } catch {
    return {}
  }
}

export function saveCare(userId, data, storage = window.localStorage) {
  storage.setItem(KEY(userId), JSON.stringify(data))
}

export const emptyRecord = () => ({ birthYear: '', notes: '', measurements: [], days: {} })
export const recordOf = (care, memberId) => ({ ...emptyRecord(), ...(care[memberId] ?? {}) })

/** Check a measurement. Returns an error key or null. */
export function checkMeasurement({ date, weightKg, heightCm }, today = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date > today) return 'date'
  const w = weightKg === '' || weightKg == null ? null : Number(weightKg)
  const h = heightCm === '' || heightCm == null ? null : Number(heightCm)
  if (w === null && h === null) return 'empty'
  if (w !== null && !(w >= 1.5 && w <= 300)) return 'weight'
  if (h !== null && !(h >= 40 && h <= 230)) return 'height'
  return null
}

/** Add a measurement (one per day: a second one that day replaces it), newest first. */
export function addMeasurement(record, m) {
  const entry = {
    date: m.date,
    weightKg: m.weightKg === '' || m.weightKg == null ? null : Math.round(Number(m.weightKg) * 10) / 10,
    heightCm: m.heightCm === '' || m.heightCm == null ? null : Math.round(Number(m.heightCm) * 10) / 10,
  }
  const rest = record.measurements.filter((x) => x.date !== entry.date)
  return { ...record, measurements: [entry, ...rest].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120) }
}

const DAY = 86_400_000

/**
 * What the measurements say. For older adults, losing 5% or more of body weight within
 * about six months without trying is a warning sign worth a doctor's visit. For children,
 * any weight loss between measurements is worth checking.
 */
export function trend(record, band) {
  const withWeight = record.measurements.filter((m) => m.weightKg != null)
  const latest = withWeight[0] ?? null
  const latestHeight = record.measurements.find((m) => m.heightCm != null) ?? null
  if (!latest) return { latest: null, latestHeight, change: null, warning: null }
  const previous = withWeight[1] ?? null
  const change = previous ? Math.round((latest.weightKg - previous.weightKg) * 10) / 10 : null
  let warning = null
  if (band === 'older') {
    const sixMonths = withWeight.filter((m) => new Date(latest.date) - new Date(m.date) <= 183 * DAY)
    const highest = Math.max(...sixMonths.map((m) => m.weightKg))
    if (highest > 0 && latest.weightKg <= highest * 0.95) warning = 'olderLoss'
  } else if (['toddler', 'child', 'preteen', 'teen'].includes(band) && change !== null && change < 0) {
    warning = 'childLoss'
  }
  return { latest, latestHeight, change, warning }
}

/** Tick a meal or set water cups for a day. Keeps the last 60 days. */
export function setDay(record, date, patch) {
  const day = { meals: {}, water: 0, ...(record.days[date] ?? {}) }
  const next = { ...day, ...patch, meals: { ...day.meals, ...(patch.meals ?? {}) } }
  next.water = Math.max(0, Math.min(WATER_CUPS_MAX, Number(next.water) || 0))
  const days = { ...record.days, [date]: next }
  const keep = Object.keys(days).sort().slice(-60)
  return { ...record, days: Object.fromEntries(keep.map((d) => [d, days[d]])) }
}

/** The last 7 days, oldest first: how many meals ticked and cups of water. */
export function lastWeek(record, today) {
  const end = new Date(`${today}T12:00:00Z`)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(end.getTime() - (6 - i) * DAY).toISOString().slice(0, 10)
    const day = record.days[d]
    return { date: d, meals: day ? SLOTS.filter((s) => day.meals?.[s]).length : 0, water: day?.water ?? 0 }
  })
}

/** Remove everything recorded for a person (used when they're removed from the household). */
export function forget(care, memberId) {
  const { [memberId]: _gone, ...rest } = care
  return rest
}
