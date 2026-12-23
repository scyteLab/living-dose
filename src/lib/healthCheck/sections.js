/**
 * The seven sections of the health check, in order.
 * `isComplete` decides when "Continue" unlocks; the same rules guard the results.
 */
export const SECTION_IDS = ['about', 'body', 'eating', 'activity', 'habits', 'mind', 'history']

export const EATING_QUESTIONS = ['fv', 'drinks', 'cubes', 'fried', 'grains']
export const MIND_QUESTIONS = ['p1', 'p2', 'g1', 'g2']
export const CONDITIONS = ['hypertension', 'type2', 'prediabetes', 'cholesterol', 'heart', 'kidney', 'pcos', 'sickle', 'asthma', 'none']

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Height, weight and waist in metric, whichever units the person typed in. */
export function toMetric(body = {}) {
  if (body.unit === 'imperial') {
    const inches = (num(body.ft) ?? 0) * 12 + (num(body.inch) ?? 0)
    const lb = num(body.lb)
    const waistIn = num(body.waist)
    return {
      heightCm: inches > 0 ? inches * 2.54 : null,
      weightKg: lb ? lb * 0.45359237 : null,
      waistCm: waistIn ? waistIn * 2.54 : null,
    }
  }
  return { heightCm: num(body.cm), weightKg: num(body.kg), waistCm: num(body.waist) }
}

export const validBody = (body) => {
  const { heightCm, weightKg, waistCm } = toMetric(body)
  const ok = heightCm >= 100 && heightCm <= 240 && weightKg >= 25 && weightKg <= 300
  const waistOk = waistCm == null || (waistCm >= 40 && waistCm <= 200)
  return ok && waistOk
}

/** Pregnancy is only asked of women of child-bearing age. */
export const asksPregnancy = (about = {}) => about.sex === 'female' && num(about.age) != null && num(about.age) <= 55

/** Blood pressure is optional: leaving both boxes empty counts as "I don't know my numbers". */
export const bpBlank = (history = {}) => !String(history.systolic ?? '').trim() && !String(history.diastolic ?? '').trim()

export const validBp = (history = {}) => {
  if (history.bpUnknown || bpBlank(history)) return true
  const sys = num(history.systolic)
  const dia = num(history.diastolic)
  return sys >= 70 && sys <= 260 && dia >= 40 && dia <= 160 && sys > dia
}

const answered = (obj = {}, keys) => keys.every((k) => obj[k] != null)

/**
 * How active someone is, in everyday words, and the weekly minutes each choice stands for.
 * 210 minutes ≈ "30 minutes of activity every day", the line the diabetes risk score uses.
 */
export const ACTIVITY_LEVELS = [
  { id: 'sitting', minutes: 30 },
  { id: 'light', minutes: 90 },
  { id: 'moderate', minutes: 210 },
  { id: 'active', minutes: 360 },
]

/** The everyday level closest to a number of minutes (for answers saved before levels existed). */
export const levelForMinutes = (minutes) => {
  if (minutes == null) return null
  if (minutes >= 300) return 'active'
  if (minutes >= 150) return 'moderate'
  if (minutes >= 60) return 'light'
  return 'sitting'
}

export const SECTION_RULES = {
  about: (a) => {
    const age = num(a.about?.age)
    if (!(age >= 18 && age <= 110) || !a.about?.sex) return false
    return asksPregnancy(a.about) ? a.about.pregnant != null : true
  },
  body: (a) => validBody(a.body),
  eating: (a) => answered(a.eating, EATING_QUESTIONS),
  activity: (a) => a.activity?.strengthDays != null && a.activity?.minutes != null && a.activity?.sleepHours != null,
  habits: (a) => answered(a.habits, ['tobacco', 'alcohol']),
  mind: (a) => a.mind?.skipped === true || answered(a.mind, MIND_QUESTIONS),
  history: (a) => (a.history?.conditions?.length ?? 0) > 0 && answered(a.history, ['highSugar', 'bpMeds', 'family']) && validBp(a.history),
}

export const isSectionComplete = (id, answers) => SECTION_RULES[id](answers)

/**
 * What's still unanswered in a section, as text keys (healthCheck namespace), so the page can say
 * exactly what to fill in instead of a vague "answer every question".
 */
export function missingParts(id, a = {}) {
  const miss = []
  const add = (ok, key) => !ok && miss.push(key)
  if (id === 'about') {
    const age = num(a.about?.age)
    add(age >= 18 && age <= 110, 'about.age')
    add(Boolean(a.about?.sex), 'about.sex')
    if (asksPregnancy(a.about)) add(a.about?.pregnant != null, 'about.pregnant')
  } else if (id === 'body') {
    const { heightCm, weightKg } = toMetric(a.body)
    add(heightCm >= 100 && heightCm <= 240, 'body.height')
    add(weightKg >= 25 && weightKg <= 300, 'body.weight')
    if (heightCm && weightKg && !validBody(a.body)) miss.push('body.waist')
  } else if (id === 'eating') {
    for (const q of EATING_QUESTIONS) add(a.eating?.[q] != null, `eating.questions.${q}.title`)
  } else if (id === 'activity') {
    add(a.activity?.minutes != null, 'activity.level')
    add(a.activity?.strengthDays != null, 'activity.strength')
    add(a.activity?.sleepHours != null, 'activity.sleep')
  } else if (id === 'habits') {
    for (const q of ['tobacco', 'alcohol']) add(a.habits?.[q] != null, `habits.questions.${q}.title`)
  } else if (id === 'mind') {
    if (a.mind?.skipped !== true) for (const q of MIND_QUESTIONS) add(a.mind?.[q] != null, `mind.questions.${q}.title`)
  } else if (id === 'history') {
    add((a.history?.conditions?.length ?? 0) > 0, 'history.conditions')
    add(validBp(a.history), 'history.bpTitle')
    for (const q of ['highSugar', 'bpMeds', 'family']) add(a.history?.[q] != null, `history.questions.${q}.title`)
  }
  return miss
}
export const firstIncomplete = (answers) => SECTION_IDS.find((id) => !isSectionComplete(id, answers)) ?? null
export const allComplete = (answers) => firstIncomplete(answers) === null
