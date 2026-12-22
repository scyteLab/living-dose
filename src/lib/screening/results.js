/**
 * Screening results from a mobile clinic or sponsored screening day (owner's document, section 9).
 * The same thresholds are in the server function staff_record_screening (migration 0027),
 * which is what's stored; this file shows the clinic worker the flags before saving and
 * explains them to the member.
 *
 * Thresholds (adults):
 *  Blood pressure (ISH 2020): normal under 130/85; raised 130–139 / 85–89; high 140/90 or more;
 *    severe 180/110 or more (urgent); low under 90/60.
 *  Blood sugar, mg/dL (WHO/ADA): fasting 100–125 raised, 126+ high; random 200+ high;
 *    300+ very high (urgent); under 70 low.
 *  BMI: under 18.5 underweight; 25–29.9 overweight; 30+ obesity.
 * A registered doctor must review these before launch.
 */
export const LIMITS = {
  systolic: [60, 260],
  diastolic: [30, 160],
  sugar: [20, 600],
  weightKg: [2, 300],
  heightCm: [45, 230],
  waistCm: [30, 200],
}
export const URGENT = ['bpSevere', 'sugarVeryHigh']
export const REFERRALS = ['none', 'dietitian', 'doctor', 'urgent']

const num = (v) => (v === '' || v == null ? null : Number(v))

/** Check what the clinic worker typed. Returns { errors, values }. */
export function checkResults(input) {
  const values = {}
  const errors = {}
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    const v = num(input[k])
    if (v === null) continue
    if (!Number.isFinite(v) || v < lo || v > hi) errors[k] = 'range'
    else values[k] = Math.round(v * 10) / 10
  }
  if ((values.systolic == null) !== (values.diastolic == null)) errors.diastolic = 'pair'
  if (values.systolic != null && values.diastolic != null && values.diastolic >= values.systolic) errors.diastolic = 'order'
  if (values.sugar != null) values.sugarType = input.sugarType === 'fasting' ? 'fasting' : 'random'
  if (!Object.keys(values).length && !Object.keys(errors).length) errors.form = 'empty'
  if (typeof input.notes === 'string' && input.notes.trim()) values.notes = input.notes.trim().slice(0, 500)
  return { errors, values }
}

export const bmiOf = ({ weightKg, heightCm }) => (weightKg && heightCm ? Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10 : null)

/** Flags for a set of checked results. */
export function flagsFor(r) {
  const flags = []
  if (r.systolic != null && r.diastolic != null) {
    if (r.systolic >= 180 || r.diastolic >= 110) flags.push('bpSevere')
    else if (r.systolic >= 140 || r.diastolic >= 90) flags.push('bpHigh')
    else if (r.systolic >= 130 || r.diastolic >= 85) flags.push('bpRaised')
    else if (r.systolic < 90 || r.diastolic < 60) flags.push('bpLow')
  }
  if (r.sugar != null) {
    if (r.sugar >= 300) flags.push('sugarVeryHigh')
    else if (r.sugar < 70) flags.push('sugarLow')
    else if (r.sugarType === 'fasting' ? r.sugar >= 126 : r.sugar >= 200) flags.push('sugarHigh')
    else if (r.sugarType === 'fasting' && r.sugar >= 100) flags.push('sugarRaised')
  }
  const bmi = bmiOf(r)
  if (bmi != null) {
    if (bmi < 18.5) flags.push('bmiUnder')
    else if (bmi >= 30) flags.push('bmiObese')
    else if (bmi >= 25) flags.push('bmiOver')
  }
  return flags
}

/** The referral to suggest; the clinic worker confirms or changes it. */
export function suggestReferral(flags) {
  if (flags.some((f) => URGENT.includes(f))) return 'urgent'
  if (flags.some((f) => ['bpHigh', 'sugarHigh', 'sugarLow', 'bpLow'].includes(f))) return 'doctor'
  if (flags.some((f) => ['bpRaised', 'sugarRaised', 'bmiOver', 'bmiObese', 'bmiUnder'].includes(f))) return 'dietitian'
  return 'none'
}

/** Where the member books, for each referral. */
export const referralLink = (referral) => (referral === 'dietitian' ? '/care?s=dietitian' : '/care?s=doctor')

/** Lagos date (YYYY-MM-DD). */
export const lagosToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(now)

/** Can a member still register? Open, not full, today or later. */
export function canRegister(event, today = lagosToday()) {
  return event.status === 'open' && event.date >= today && (event.capacity == null || (event.registered ?? 0) < event.capacity)
}
