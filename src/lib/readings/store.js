/**
 * Where readings come from, gathered into one history per kind (newest first), so every
 * explanation can say how a reading compares with earlier ones:
 *  · readings entered in "Understand my numbers" (table health_readings, migration 0029)
 *  · daily check-ins (blood pressure, blood sugar)
 *  · health checks (blood pressure, weight, height, waist, BMI)
 *  · mobile clinic screening results
 * Demo mode keeps entered readings in this browser.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { loadCheckins } from '@/lib/checkin/checkins'
import { loadMeasureHistory } from '@/lib/healthCheck/storage'
import { myScreenings } from '@/lib/screening/service'
import { cleanReading } from './explain'

const remote = isSupabaseConfigured
const KEY = (userId) => `ld.readings.${userId}`
export const SOURCES = ['mine', 'checkin', 'healthCheck', 'screening']

const readLocal = (userId) => {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY(userId)))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** A stored row → the values explainReading understands. */
export function toValues(kind, r) {
  if (kind === 'bp') return { systolic: r.value1, diastolic: r.value2 }
  if (kind === 'sugar') return { mgdl: r.value1, context: r.context ?? 'random' }
  if (kind === 'bmi') return { weightKg: r.value1, heightCm: r.value2, bmi: Math.round((r.value1 / (r.value2 / 100) ** 2) * 10) / 10 }
  if (kind === 'waist') return { waistCm: r.value1, heightCm: r.value2 ?? null, sex: r.context ?? null }
  if (kind === 'weight') return { weightKg: r.value1 }
  return { pulse: r.value1 }
}

/** The values → a stored row. */
export function toRow(kind, v) {
  if (kind === 'bp') return { value1: v.systolic, value2: v.diastolic, context: null }
  if (kind === 'sugar') return { value1: v.mgdl, value2: null, context: v.context }
  if (kind === 'bmi') return { value1: v.weightKg, value2: v.heightCm, context: null }
  if (kind === 'waist') return { value1: v.waistCm, value2: v.heightCm, context: v.heightCm ? null : v.sex }
  if (kind === 'weight') return { value1: v.weightKg, value2: null, context: null }
  return { value1: v.pulse, value2: null, context: null }
}

/** Readings the member entered themselves, newest first. */
export async function myReadings(userId) {
  if (!remote) return readLocal(userId)
  const { data, error } = await supabase.from('health_readings').select('*').order('taken_at', { ascending: false }).limit(300)
  if (error) throw error
  return data.map((r) => ({
    id: r.id,
    kind: r.kind,
    value1: Number(r.value1),
    value2: r.value2 == null ? null : Number(r.value2),
    context: r.context,
    symptoms: r.symptoms ?? [],
    takenAt: r.taken_at,
  }))
}

export async function saveReading(userId, kind, input, symptoms = [], takenAt = new Date().toISOString()) {
  const { values, error } = cleanReading(kind, input)
  if (error) throw Object.assign(new Error(error), { kind: error })
  const row = { kind, ...toRow(kind, values), symptoms, taken_at: takenAt }
  cache = null
  if (remote) {
    const { error: e } = await supabase.from('health_readings').insert(row)
    if (e) throw Object.assign(new Error('save'), { kind: 'save' })
    return
  }
  const list = readLocal(userId)
  window.localStorage.setItem(
    KEY(userId),
    JSON.stringify([{ id: `r-${Date.now().toString(36)}`, kind, ...toRow(kind, values), symptoms, takenAt }, ...list].slice(0, 300)),
  )
}

export async function deleteReading(userId, id) {
  cache = null
  if (remote) {
    await supabase.from('health_readings').delete().eq('id', id)
    return
  }
  window.localStorage.setItem(KEY(userId), JSON.stringify(readLocal(userId).filter((r) => r.id !== id)))
}

/**
 * Everything known, by kind: { bp: [{ at, source, id?, systolic, diastolic }], sugar: […], … },
 * newest first. Sources that can't be reached are skipped.
 */
let cache = null // { userId, at, promise }: several fold-outs on one page share one load

/** readingHistory, reused for a few seconds so a page with several explanations loads once. */
export function cachedHistory(userId) {
  if (!cache || cache.userId !== userId || Date.now() - cache.at > 15_000) cache = { userId, at: Date.now(), promise: readingHistory(userId) }
  return cache.promise
}

export async function readingHistory(userId) {
  const out = { bp: [], sugar: [], bmi: [], waist: [], weight: [], pulse: [] }
  const add = (kind, at, source, values, extra = {}) => at && out[kind].push({ at, source, ...values, ...extra })
  const [mine, checks, screenings] = await Promise.all([
    myReadings(userId).catch(() => []),
    loadMeasureHistory(userId).catch(() => []),
    myScreenings(userId).catch(() => []),
  ])
  for (const r of mine) add(r.kind, r.takenAt, 'mine', toValues(r.kind, r), { id: r.id, symptoms: r.symptoms })
  for (const c of loadCheckins(userId)) {
    const at = c.at ?? `${c.date}T12:00:00`
    if (c.bp) add('bp', at, 'checkin', { systolic: c.bp.systolic, diastolic: c.bp.diastolic })
    if (c.sugar) add('sugar', at, 'checkin', { mgdl: c.sugar, context: c.sugarType ?? 'random' })
  }
  for (const m of checks) {
    if (m.systolic && m.diastolic) add('bp', m.at, 'healthCheck', { systolic: m.systolic, diastolic: m.diastolic })
    if (m.weightKg) add('weight', m.at, 'healthCheck', { weightKg: m.weightKg })
    if (m.weightKg && m.heightCm) add('bmi', m.at, 'healthCheck', { weightKg: m.weightKg, heightCm: m.heightCm, bmi: m.bmi })
    if (m.waistCm) add('waist', m.at, 'healthCheck', { waistCm: m.waistCm, heightCm: m.heightCm, sex: m.sex })
  }
  for (const s of screenings) {
    const r = s.results
    if (!r) continue
    const at = s.recordedAt ?? `${s.date}T12:00:00`
    if (r.systolic && r.diastolic) add('bp', at, 'screening', { systolic: r.systolic, diastolic: r.diastolic })
    if (r.sugar) add('sugar', at, 'screening', { mgdl: r.sugar, context: r.sugarType ?? 'random' })
    if (r.weightKg) add('weight', at, 'screening', { weightKg: r.weightKg })
    if (r.weightKg && r.heightCm)
      add('bmi', at, 'screening', { weightKg: r.weightKg, heightCm: r.heightCm, bmi: Math.round((r.weightKg / (r.heightCm / 100) ** 2) * 10) / 10 })
    if (r.waistCm) add('waist', at, 'screening', { waistCm: r.waistCm, heightCm: r.heightCm ?? null })
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => String(b.at).localeCompare(String(a.at)))
  return out
}

/** Earlier readings for comparison: everything except the one being explained. */
export const earlierThan = (list, at) => list.filter((r) => !at || String(r.at) < String(at))

/** A history item → the input explainReading expects. */
export function inputOf(kind, item, profile = {}) {
  if (kind === 'bp') return { systolic: item.systolic, diastolic: item.diastolic }
  if (kind === 'sugar') return { sugar: item.mgdl, unit: 'mgdl', context: item.context }
  if (kind === 'bmi') return { weightKg: item.weightKg, heightCm: item.heightCm }
  if (kind === 'waist') return { waistCm: item.waistCm, heightCm: item.heightCm ?? null, sex: item.sex ?? profile.sex }
  if (kind === 'weight') return { weightKg: item.weightKg }
  return { pulse: item.pulse }
}

/** Explain a stored reading against the readings that came before it. */
export function explainItem(kind, list, index, profile, explain) {
  const item = list[index]
  return explain(kind, inputOf(kind, item, profile), { history: list.slice(index + 1), symptoms: item.symptoms ?? [], profile, now: new Date(item.at) })
}
