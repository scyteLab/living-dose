/**
 * Health calculators. Standard published formulas, metric units.
 * Results are for screening and education only; the page says so.
 */
import { toMetric } from '@/lib/healthCheck/sections'

const round = (n, dp = 0) => Number(n.toFixed(dp))
const ok = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max

export const LIMITS = {
  heightCm: [100, 240],
  weightKg: [25, 300],
  age: [18, 110],
  waistCm: [40, 200],
  neckCm: [20, 70],
  hipCm: [50, 200],
}

const valid = (key, n) => ok(n, ...LIMITS[key])

/** BMI with the WHO adult bands. */
export function bmi({ heightCm, weightKg }) {
  if (!valid('heightCm', heightCm) || !valid('weightKg', weightKg)) return null
  const value = round(weightKg / (heightCm / 100) ** 2, 1)
  const band = value < 18.5 ? 'under' : value < 25 ? 'healthy' : value < 30 ? 'over' : 'obese'
  return { value, band }
}

/** The weight range that gives a healthy BMI (18.5 to 24.9) at this height. */
export function healthyWeight({ heightCm, weightKg }) {
  if (!valid('heightCm', heightCm)) return null
  const m2 = (heightCm / 100) ** 2
  const min = round(18.5 * m2)
  const max = round(24.9 * m2)
  let position = null
  if (valid('weightKg', weightKg)) position = weightKg < min ? 'below' : weightKg > max ? 'above' : 'within'
  const toGo = position === 'above' ? round(weightKg - max) : position === 'below' ? round(min - weightKg) : 0
  return { min, max, position, toGo }
}

export const ACTIVITY = { low: 1.2, light: 1.375, moderate: 1.55, high: 1.725 }

/**
 * Daily calories: Mifflin-St Jeor resting energy, times activity.
 * goal: 'keep' | 'lose' (about 0.5 kg a week) | 'gain' (slow, healthy gain).
 */
export function calories({ heightCm, weightKg, age, sex, activity = 'light', goal = 'keep' }) {
  if (!valid('heightCm', heightCm) || !valid('weightKg', weightKg) || !valid('age', age) || !['male', 'female'].includes(sex)) return null
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
  const keep = bmr * (ACTIVITY[activity] ?? ACTIVITY.light)
  const floor = sex === 'male' ? 1500 : 1200
  const target = goal === 'lose' ? Math.max(floor, keep - 500) : goal === 'gain' ? keep + 300 : keep
  const r50 = (n) => Math.round(n / 50) * 50
  return { bmr: r50(bmr), keep: r50(keep), target: r50(target) }
}

/** Daily water: about 35 ml per kg, more for activity, pregnancy and breastfeeding. Glasses of 250 ml. */
export function water({ weightKg, activeMinutes = 0, stage = 'none' }) {
  if (!valid('weightKg', weightKg)) return null
  let ml = weightKg * 35
  ml += Math.min(3, Math.max(0, Math.round(activeMinutes / 30))) * 350
  if (stage === 'pregnant') ml += 300
  if (stage === 'breastfeeding') ml += 700
  ml = Math.min(5000, Math.max(1500, ml))
  const litres = round(ml / 1000, 1)
  return { litres, glasses: Math.round(ml / 250) }
}

/**
 * Body fat: the US Navy tape-measure method (waist and neck, plus hips for women).
 * Bands from the American Council on Exercise.
 */
export function bodyFat({ heightCm, waistCm, neckCm, hipCm, sex }) {
  if (!valid('heightCm', heightCm) || !valid('waistCm', waistCm) || !valid('neckCm', neckCm)) return null
  let pct
  if (sex === 'male') {
    if (waistCm <= neckCm) return null
    pct = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450
  } else if (sex === 'female') {
    if (!valid('hipCm', hipCm) || waistCm + hipCm <= neckCm) return null
    pct = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450
  } else return null
  if (!Number.isFinite(pct) || pct < 2 || pct > 70) return null
  const value = round(pct, 1)
  const cut = sex === 'male' ? [6, 14, 18, 25] : [14, 21, 25, 32]
  const band = value < cut[0] ? 'essential' : value < cut[1] ? 'athletic' : value < cut[2] ? 'fit' : value < cut[3] ? 'average' : 'high'
  return { value, band }
}

/** Waist check: keep your waist to less than half your height. */
export function waistCheck({ heightCm, waistCm }) {
  if (!valid('heightCm', heightCm) || !valid('waistCm', waistCm)) return null
  const value = round(waistCm / heightCm, 2)
  const band = value < 0.5 ? 'healthy' : value < 0.6 ? 'raised' : 'high'
  return { value, band, aim: round(heightCm / 2) }
}

/** Fill the calculators from the latest health check, so most people type nothing. */
export function fromRecord(record) {
  if (!record?.answers) return {}
  const { heightCm, weightKg, waistCm } = toMetric(record.answers.body ?? {})
  const about = record.answers.about ?? {}
  const age = Number(about.age)
  const minutes = Number(record.answers.activity?.minutes)
  const out = {}
  if (valid('heightCm', heightCm)) out.heightCm = round(heightCm)
  if (valid('weightKg', weightKg)) out.weightKg = round(weightKg, 1)
  if (valid('waistCm', waistCm)) out.waistCm = round(waistCm)
  if (valid('age', age)) out.age = age
  if (['male', 'female'].includes(about.sex)) out.sex = about.sex
  if (about.pregnant === 1) out.stage = 'pregnant'
  if (Number.isFinite(minutes)) {
    // Weekly minutes from the health check
    out.activity = minutes >= 300 ? 'high' : minutes >= 150 ? 'moderate' : minutes >= 60 ? 'light' : 'low'
    out.activeMinutes = Math.round(minutes / 7)
  }
  return out
}
