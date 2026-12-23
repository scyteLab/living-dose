/**
 * "Understand your numbers": calm, plain-language explanations of health readings, so a
 * reading like 110/95 informs instead of frightening.
 *
 * explainReading(kind, input, context) → {
 *   level:   'healthy' | 'watch' | 'soon' | 'now'   (four calm levels; red only for "now")
 *   gauges:  scales with coloured bands and a marker, one per number (blood pressure has two)
 *   meaning, worry, todo[], urgent:  text keys + values (numbers namespace)
 *   pattern: what earlier readings show (a one-off, a repeated pattern, improving, worsening)
 * }
 *
 * Thresholds follow WHO and international guidance (ISH 2020 for blood pressure, WHO/ADA for
 * blood sugar, WHO for BMI and waist, AHA for resting pulse). One reading is never a diagnosis:
 * the advice for a first raised reading is to measure again, and it firms up only when earlier
 * readings show the same. A registered doctor must review these before launch.
 */

export const LEVELS = ['healthy', 'watch', 'soon', 'now']
export const KINDS = ['bp', 'sugar', 'bmi', 'waist', 'weight', 'pulse']
export const SUGAR_CONTEXTS = ['fasting', 'random', 'afterMeal']
/** Symptoms that change the advice for a high or low reading. */
export const RED_FLAGS = ['chestPain', 'severeHeadache', 'vision', 'weakness', 'breathless', 'confused', 'fainting']

const rank = (l) => LEVELS.indexOf(l)
const worst = (...ls) => ls.reduce((a, b) => (rank(b) > rank(a) ? b : a), 'healthy')
const num = (v) => (v === '' || v == null ? null : Number(v))
const round1 = (n) => Math.round(n * 10) / 10

// ---------------------------------------------------------------- checking what was typed
const LIMITS = {
  systolic: [60, 260],
  diastolic: [30, 160],
  sugarMgdl: [20, 600],
  weightKg: [2, 300],
  heightCm: [45, 230],
  waistCm: [30, 200],
  pulse: [25, 230],
}
const inRange = (k, v) => v != null && Number.isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1]

/** mmol/L → mg/dL (blood sugar meters in Nigeria use both). */
export const toMgdl = (value, unit) => (unit === 'mmol' ? Math.round(value * 18) : Math.round(value))

/** Check and tidy a reading. Returns { values } or { error }. */
export function cleanReading(kind, input = {}) {
  if (kind === 'bp') {
    const systolic = num(input.systolic)
    const diastolic = num(input.diastolic)
    if (!inRange('systolic', systolic) || !inRange('diastolic', diastolic)) return { error: 'bpRange' }
    if (diastolic >= systolic) return { error: 'bpOrder' }
    return { values: { systolic: Math.round(systolic), diastolic: Math.round(diastolic) } }
  }
  if (kind === 'sugar') {
    const raw = num(input.sugar)
    if (raw == null || !Number.isFinite(raw)) return { error: 'sugarRange' }
    const mgdl = toMgdl(raw, input.unit)
    if (!inRange('sugarMgdl', mgdl)) return { error: 'sugarRange' }
    return { values: { mgdl, context: SUGAR_CONTEXTS.includes(input.context) ? input.context : 'random' } }
  }
  if (kind === 'bmi') {
    const weightKg = num(input.weightKg)
    const heightCm = num(input.heightCm)
    if (!inRange('weightKg', weightKg) || !inRange('heightCm', heightCm)) return { error: 'bmiRange' }
    return { values: { weightKg: round1(weightKg), heightCm: round1(heightCm), bmi: round1(weightKg / (heightCm / 100) ** 2) } }
  }
  if (kind === 'waist') {
    const waistCm = num(input.waistCm)
    const heightCm = num(input.heightCm)
    if (!inRange('waistCm', waistCm)) return { error: 'waistRange' }
    if (heightCm != null && !inRange('heightCm', heightCm)) return { error: 'heightRange' }
    if (heightCm == null && !['male', 'female'].includes(input.sex)) return { error: 'waistNeeds' }
    return { values: { waistCm: round1(waistCm), heightCm: heightCm == null ? null : round1(heightCm), sex: input.sex ?? null } }
  }
  if (kind === 'weight') {
    const weightKg = num(input.weightKg)
    if (!inRange('weightKg', weightKg)) return { error: 'weightRange' }
    return { values: { weightKg: round1(weightKg) } }
  }
  if (kind === 'pulse') {
    const pulse = num(input.pulse)
    if (!inRange('pulse', pulse)) return { error: 'pulseRange' }
    return { values: { pulse: Math.round(pulse) } }
  }
  return { error: 'kind' }
}

// ---------------------------------------------------------------- blood pressure
const SYS_BANDS = [
  { from: 70, to: 90, level: 'watch', key: 'low' },
  { from: 90, to: 130, level: 'healthy', key: 'healthy' },
  { from: 130, to: 140, level: 'watch', key: 'raised' },
  { from: 140, to: 160, level: 'soon', key: 'high' },
  { from: 160, to: 180, level: 'soon', key: 'veryHigh' },
  { from: 180, to: 220, level: 'now', key: 'severe' },
]
const DIA_BANDS = [
  { from: 40, to: 60, level: 'watch', key: 'low' },
  { from: 60, to: 85, level: 'healthy', key: 'healthy' },
  { from: 85, to: 90, level: 'watch', key: 'raised' },
  { from: 90, to: 100, level: 'soon', key: 'high' },
  { from: 100, to: 120, level: 'soon', key: 'veryHigh' },
  { from: 120, to: 140, level: 'now', key: 'severe' },
]
const bandOf = (bands, v) => bands.find((b) => v >= b.from && v < b.to) ?? (v < bands[0].from ? bands[0] : bands.at(-1))

/** Where a blood pressure reading sits: 'low' | 'healthy' | 'raised' | 'high' | 'veryHigh' | 'severe'. */
export function bpBand({ systolic, diastolic }) {
  if (systolic >= 180 || diastolic >= 120) return 'severe'
  if (systolic >= 160 || diastolic >= 100) return 'veryHigh'
  if (systolic >= 140 || diastolic >= 90) return 'high'
  if (systolic >= 130 || diastolic >= 85) return 'raised'
  if (systolic < 90 || diastolic < 60) return 'low'
  return 'healthy'
}

const HIGH_BP = ['high', 'veryHigh', 'severe']

function explainBp(v, { history, symptoms }) {
  const band = bpBand(v)
  const top = bandOf(SYS_BANDS, v.systolic).key
  const bottom = bandOf(DIA_BANDS, v.diastolic).key
  // Which number drives it (both can be out of range on their own)
  const ordered = ['low', 'healthy', 'raised', 'high', 'veryHigh', 'severe']
  const which =
    band === 'healthy'
      ? null
      : band === 'low'
        ? top === 'low' && bottom === 'low'
          ? 'both'
          : top === 'low'
            ? 'top'
            : 'bottom'
        : top === bottom
          ? 'both'
          : ordered.indexOf(top) > ordered.indexOf(bottom)
            ? 'top'
            : 'bottom'

  const earlier = history.filter((h) => h.systolic && h.diastolic).slice(0, 5)
  const earlierHigh = earlier.filter((h) => HIGH_BP.includes(bpBand(h))).length
  const repeated = HIGH_BP.includes(band) && earlierHigh >= 1
  const redFlag = symptoms.some((s) => RED_FLAGS.includes(s))

  let level = { healthy: 'healthy', raised: 'watch', low: 'watch', high: 'watch', veryHigh: 'soon', severe: 'now' }[band]
  if (band === 'high' && repeated) level = 'soon'
  if (band === 'low' && symptoms.some((s) => ['fainting', 'confused', 'weakness'].includes(s))) level = 'soon'
  if (redFlag && ['high', 'veryHigh'].includes(band)) level = 'now'

  const p = { sys: v.systolic, dia: v.diastolic }
  const todo =
    band === 'healthy'
      ? ['bp.todo.keep', 'bp.todo.yearly']
      : band === 'raised'
        ? ['bp.todo.remeasure', 'bp.todo.lessSalt', 'bp.todo.move', 'bp.todo.monthly']
        : band === 'low'
          ? ['bp.todo.lowDrink', 'bp.todo.lowStand', 'bp.todo.lowDoctor']
          : band === 'high' && !repeated
            ? ['bp.todo.remeasure', 'bp.todo.recheckDays', 'bp.todo.lessSalt', 'bp.todo.doctorIfStill']
            : band === 'high'
              ? ['bp.todo.bookDoctorWeeks', 'bp.todo.lessSalt', 'bp.todo.keepLog', 'bp.todo.noStopMeds']
              : band === 'veryHigh'
                ? ['bp.todo.remeasure', 'bp.todo.bookDoctorDays', 'bp.todo.noStopMeds']
                : ['bp.todo.remeasureNow', 'bp.todo.hospitalToday']

  return {
    level,
    band,
    gauges: [
      { label: 'bp.top', value: v.systolic, unit: 'mmHg', min: 70, max: 220, bands: SYS_BANDS },
      { label: 'bp.bottom', value: v.diastolic, unit: 'mmHg', min: 40, max: 140, bands: DIA_BANDS },
    ],
    valueText: `${v.systolic}/${v.diastolic}`,
    unit: 'mmHg',
    meaning: [{ key: `bp.meaning.${band}${which && band !== 'severe' && band !== 'healthy' ? `.${which}` : ''}`, params: p }],
    explain: { key: 'bp.whatAreTheNumbers' },
    worry: { key: redFlag && level === 'now' ? 'bp.worry.redFlag' : `bp.worry.${band}${band === 'high' && repeated ? 'Repeated' : ''}`, params: p },
    todo,
    urgent: { key: 'bp.urgent' },
    tips: band === 'healthy' ? [] : ['bp.tips.howToMeasure'],
  }
}

// ---------------------------------------------------------------- blood sugar
const SUGAR_BANDS = {
  fasting: [
    { from: 20, to: 54, level: 'now', key: 'veryLow' },
    { from: 54, to: 70, level: 'watch', key: 'low' },
    { from: 70, to: 100, level: 'healthy', key: 'healthy' },
    { from: 100, to: 126, level: 'watch', key: 'raised' },
    { from: 126, to: 250, level: 'soon', key: 'high' },
    { from: 250, to: 400, level: 'soon', key: 'veryHigh' },
  ],
  random: [
    { from: 20, to: 54, level: 'now', key: 'veryLow' },
    { from: 54, to: 70, level: 'watch', key: 'low' },
    { from: 70, to: 140, level: 'healthy', key: 'healthy' },
    { from: 140, to: 200, level: 'watch', key: 'raised' },
    { from: 200, to: 300, level: 'soon', key: 'high' },
    { from: 300, to: 400, level: 'now', key: 'veryHigh' },
  ],
  afterMeal: [
    { from: 20, to: 54, level: 'now', key: 'veryLow' },
    { from: 54, to: 70, level: 'watch', key: 'low' },
    { from: 70, to: 140, level: 'healthy', key: 'healthy' },
    { from: 140, to: 200, level: 'watch', key: 'raised' },
    { from: 200, to: 300, level: 'soon', key: 'high' },
    { from: 300, to: 400, level: 'now', key: 'veryHigh' },
  ],
}

export function sugarBand({ mgdl, context = 'random' }) {
  return bandOf(SUGAR_BANDS[context] ?? SUGAR_BANDS.random, mgdl)
}

function explainSugar(v, { history, symptoms }) {
  const b = sugarBand(v)
  const earlier = history.filter((h) => h.mgdl).slice(0, 5)
  const earlierHigh = earlier.filter((h) => ['high', 'veryHigh'].includes(sugarBand(h).key)).length
  const repeated = ['high', 'raised'].includes(b.key) && earlierHigh >= 1
  let level = b.level
  if (b.key === 'high' && !repeated && v.context !== 'fasting') level = 'watch'
  if (b.key === 'veryHigh' && symptoms.some((s) => ['confused', 'fainting', 'breathless'].includes(s))) level = 'now'
  if (b.key === 'low' && symptoms.some((s) => ['confused', 'fainting'].includes(s))) level = 'now'
  const p = { value: v.mgdl, mmol: round1(v.mgdl / 18) }
  const todo = {
    veryLow: ['sugar.todo.eatNow', 'sugar.todo.recheck15', 'sugar.todo.helpIfNotBetter'],
    low: ['sugar.todo.eatNow', 'sugar.todo.recheck15', 'sugar.todo.lowDoctor'],
    healthy: ['sugar.todo.keep', 'sugar.todo.yearly'],
    raised: ['sugar.todo.fastingTest', 'sugar.todo.food', 'sugar.todo.move', 'sugar.todo.dietitian'],
    high: repeated
      ? ['sugar.todo.bookDoctorWeeks', 'sugar.todo.food', 'sugar.todo.keepLog']
      : ['sugar.todo.fastingTest', 'sugar.todo.doctorIfStill', 'sugar.todo.food'],
    veryHigh: ['sugar.todo.drinkWater', 'sugar.todo.doctorToday', 'sugar.todo.noStopMeds'],
  }[b.key]
  return {
    level,
    band: b.key,
    gauges: [{ label: `sugar.contexts.${v.context}`, value: v.mgdl, unit: 'mg/dL', min: 40, max: 400, bands: SUGAR_BANDS[v.context] }],
    valueText: String(v.mgdl),
    unit: 'mg/dL',
    meaning: [{ key: `sugar.meaning.${b.key}`, params: { ...p, context: v.context } }],
    explain: { key: `sugar.whatIs.${v.context}` },
    worry: { key: `sugar.worry.${b.key}${repeated ? 'Repeated' : ''}`, params: p },
    todo,
    urgent: { key: 'sugar.urgent' },
    tips: ['sugar.tips.units'],
  }
}

// ---------------------------------------------------------------- BMI
const BMI_BANDS = [
  { from: 12, to: 18.5, level: 'watch', key: 'under' },
  { from: 18.5, to: 25, level: 'healthy', key: 'healthy' },
  { from: 25, to: 30, level: 'watch', key: 'over' },
  { from: 30, to: 35, level: 'soon', key: 'obese' },
  { from: 35, to: 45, level: 'soon', key: 'severe' },
]

function explainBmi(v, { profile }) {
  const b = bandOf(BMI_BANDS, v.bmi)
  const p = { value: v.bmi, min: Math.round(18.5 * (v.heightCm / 100) ** 2), max: Math.round(24.9 * (v.heightCm / 100) ** 2) }
  const todo = {
    under: ['bmi.todo.eatMore', 'bmi.todo.dietitian', 'bmi.todo.doctorIfLosing'],
    healthy: ['bmi.todo.keep'],
    over: ['bmi.todo.smallSteps', 'bmi.todo.waist', 'bmi.todo.move'],
    obese: ['bmi.todo.smallSteps', 'bmi.todo.dietitian', 'bmi.todo.checkBpSugar'],
    severe: ['bmi.todo.doctor', 'bmi.todo.dietitian', 'bmi.todo.checkBpSugar'],
  }[b.key]
  return {
    level: profile?.pregnant ? 'healthy' : b.level,
    band: b.key,
    gauges: [{ label: 'bmi.label', value: v.bmi, unit: '', min: 14, max: 42, bands: BMI_BANDS }],
    valueText: String(v.bmi),
    unit: '',
    meaning: [{ key: profile?.pregnant ? 'bmi.meaning.pregnant' : `bmi.meaning.${b.key}`, params: p }],
    explain: { key: 'bmi.whatIs' },
    worry: { key: `bmi.worry.${b.key}`, params: p },
    todo: profile?.pregnant ? ['bmi.todo.pregnant'] : todo,
    urgent: null,
    tips: ['bmi.tips.limits'],
  }
}

// ---------------------------------------------------------------- waist
const WHTR_BANDS = [
  { from: 0.35, to: 0.5, level: 'healthy', key: 'healthy' },
  { from: 0.5, to: 0.6, level: 'watch', key: 'raised' },
  { from: 0.6, to: 0.8, level: 'soon', key: 'high' },
]
const WAIST_CM = {
  male: [
    { from: 60, to: 94, level: 'healthy', key: 'healthy' },
    { from: 94, to: 102, level: 'watch', key: 'raised' },
    { from: 102, to: 140, level: 'soon', key: 'high' },
  ],
  female: [
    { from: 55, to: 80, level: 'healthy', key: 'healthy' },
    { from: 80, to: 88, level: 'watch', key: 'raised' },
    { from: 88, to: 130, level: 'soon', key: 'high' },
  ],
}

function explainWaist(v) {
  const byHeight = v.heightCm != null
  const ratio = byHeight ? Math.round((v.waistCm / v.heightCm) * 100) / 100 : null
  const bands = byHeight ? WHTR_BANDS : WAIST_CM[v.sex]
  const b = bandOf(bands, byHeight ? ratio : v.waistCm)
  const p = {
    waist: v.waistCm,
    ratio,
    pct: ratio == null ? null : Math.round(ratio * 100),
    aim: byHeight ? Math.floor(v.heightCm / 2) : v.sex === 'male' ? 94 : 80,
  }
  return {
    level: b.level === 'soon' ? 'watch' : b.level, // waist alone is a reason to act, not to rush to a doctor
    band: b.key,
    gauges: [
      byHeight
        ? { label: 'waist.ratioLabel', value: ratio, unit: '', min: 0.35, max: 0.8, bands }
        : { label: 'waist.cmLabel', value: v.waistCm, unit: 'cm', min: bands[0].from, max: bands.at(-1).to, bands },
    ],
    valueText: byHeight ? `${v.waistCm} cm` : `${v.waistCm} cm`,
    unit: '',
    meaning: [{ key: `waist.meaning.${b.key}.${byHeight ? 'height' : 'cm'}`, params: p }],
    explain: { key: 'waist.whatIs' },
    worry: { key: `waist.worry.${b.key}`, params: p },
    todo: b.key === 'healthy' ? ['waist.todo.keep'] : ['waist.todo.food', 'waist.todo.move', 'waist.todo.checkBpSugar'],
    urgent: null,
    tips: ['waist.tips.howToMeasure'],
  }
}

// ---------------------------------------------------------------- weight change
const DAY = 86_400_000

function explainWeight(v, { history, profile, now }) {
  const earlier = history.filter((h) => h.weightKg && new Date(h.at) < now && now - new Date(h.at) <= 200 * DAY)
  const oldest = earlier.at(-1) ?? null
  const p = { value: v.weightKg }
  if (!oldest) {
    return {
      level: 'healthy',
      band: 'first',
      gauges: [],
      valueText: `${v.weightKg} kg`,
      unit: 'kg',
      meaning: [{ key: 'weight.meaning.first', params: p }],
      explain: { key: 'weight.whatIs' },
      worry: { key: 'weight.worry.first', params: p },
      todo: ['weight.todo.sameTime', 'weight.todo.bmi'],
      urgent: null,
      tips: [],
    }
  }
  const change = round1(v.weightKg - oldest.weightKg)
  const pct = Math.round((change / oldest.weightKg) * 1000) / 10
  const months = Math.max(1, Math.round((now - new Date(oldest.at)) / (30 * DAY)))
  const band = pct <= -5 ? 'bigLoss' : pct < -2 ? 'loss' : pct >= 5 ? 'bigGain' : pct > 2 ? 'gain' : 'steady'
  const goalLoss = profile?.goal === 'weight'
  let level = { bigLoss: goalLoss ? 'healthy' : 'soon', loss: 'healthy', steady: 'healthy', gain: 'watch', bigGain: 'watch' }[band]
  if (band === 'bigLoss' && profile?.age >= 65) level = 'soon'
  const q = { ...p, change: Math.abs(change), pct: Math.abs(pct), months, from: oldest.weightKg }
  return {
    level,
    band,
    gauges: [],
    valueText: `${v.weightKg} kg`,
    unit: 'kg',
    meaning: [{ key: `weight.meaning.${band}`, params: q }],
    explain: { key: 'weight.whatIs' },
    worry: { key: `weight.worry.${band}${band === 'bigLoss' && goalLoss ? 'Goal' : ''}`, params: q },
    todo: {
      bigLoss: goalLoss ? ['weight.todo.slowDown', 'weight.todo.protein'] : ['weight.todo.doctorLoss', 'weight.todo.eatWell'],
      loss: ['weight.todo.keepGoing'],
      steady: ['weight.todo.keepGoing'],
      gain: ['weight.todo.portions', 'weight.todo.move'],
      bigGain: ['weight.todo.portions', 'weight.todo.dietitian', 'weight.todo.swelling'],
    }[band],
    urgent: null,
    tips: [],
  }
}

// ---------------------------------------------------------------- resting pulse
const PULSE_BANDS = [
  { from: 30, to: 50, level: 'soon', key: 'veryLow' },
  { from: 50, to: 60, level: 'watch', key: 'low' },
  { from: 60, to: 101, level: 'healthy', key: 'healthy' },
  { from: 101, to: 121, level: 'watch', key: 'fast' },
  { from: 121, to: 200, level: 'soon', key: 'veryFast' },
]

function explainPulse(v, { symptoms }) {
  const b = bandOf(PULSE_BANDS, v.pulse)
  const redFlag = symptoms.some((s) => ['chestPain', 'fainting', 'breathless', 'confused'].includes(s))
  const level = redFlag && b.key !== 'healthy' ? 'now' : b.level
  const p = { value: v.pulse }
  return {
    level,
    band: b.key,
    gauges: [{ label: 'pulse.label', value: v.pulse, unit: 'bpm', min: 35, max: 160, bands: PULSE_BANDS }],
    valueText: String(v.pulse),
    unit: 'bpm',
    meaning: [{ key: `pulse.meaning.${b.key}`, params: p }],
    explain: { key: 'pulse.whatIs' },
    worry: { key: `pulse.worry.${b.key}`, params: p },
    todo:
      b.key === 'healthy'
        ? ['pulse.todo.keep']
        : ['pulse.todo.rest', 'pulse.todo.remeasure', b.level === 'soon' ? 'pulse.todo.doctorSoon' : 'pulse.todo.doctorIfStill'],
    urgent: { key: 'pulse.urgent' },
    tips: ['pulse.tips.howToMeasure'],
  }
}

// ---------------------------------------------------------------- what earlier readings show
function levelOf(kind, values, context) {
  try {
    return EXPLAIN[kind](values, { history: [], symptoms: [], profile: context.profile, now: context.now }).level
  } catch {
    return null
  }
}

/** Earlier readings compared with this one, newest first in `history`. */
export function patternOf(kind, values, level, history, context) {
  if (kind === 'weight' || !history.length) return null
  const earlier = history.slice(0, 5)
  const levels = earlier.map((h) => levelOf(kind, h, context)).filter(Boolean)
  if (!levels.length) return null
  const healthyBefore = levels.filter((l) => l === 'healthy').length
  const n = levels.length
  if (level !== 'healthy' && healthyBefore === n) return { key: 'pattern.oneOff', params: { count: n } }
  if (level !== 'healthy' && healthyBefore === 0) return { key: 'pattern.repeated', params: { count: n } }
  if (level === 'healthy' && healthyBefore === n) return { key: 'pattern.steady', params: { count: n } }
  const last = levels[0]
  if (rank(level) < rank(last)) return { key: 'pattern.improving', params: { count: n } }
  if (rank(level) > rank(last)) return { key: 'pattern.worsening', params: { count: n } }
  return { key: 'pattern.mixed', params: { count: n } }
}

const EXPLAIN = { bp: explainBp, sugar: explainSugar, bmi: explainBmi, waist: explainWaist, weight: explainWeight, pulse: explainPulse }

/**
 * Explain a reading. `context`: { history (same kind, newest first), symptoms (RED_FLAGS ids),
 * profile: { age, sex, pregnant, goal }, now }.
 */
export function explainReading(kind, input, context = {}) {
  const cleaned = cleanReading(kind, input)
  if (cleaned.error) return { error: cleaned.error }
  const ctx = { history: context.history ?? [], symptoms: context.symptoms ?? [], profile: context.profile ?? {}, now: context.now ?? new Date() }
  const result = EXPLAIN[kind](cleaned.values, ctx)
  return { kind, values: cleaned.values, ...result, pattern: patternOf(kind, cleaned.values, result.level, ctx.history, ctx) }
}

/** The most serious level among several explanations (for a summary line). */
export const overallLevel = (explanations) => worst(...explanations.filter(Boolean).map((e) => e.level ?? 'healthy'))

/** Where a value sits on a gauge, 0–100. */
export const gaugePct = (g, value = g.value) => Math.max(0, Math.min(100, ((value - g.min) / (g.max - g.min)) * 100))
