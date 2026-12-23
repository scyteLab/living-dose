import { describe, expect, it } from 'vitest'
import { bpBand, cleanReading, explainReading, gaugePct, sugarBand, toMgdl } from './explain'

const now = new Date('2026-12-23T12:00:00Z')

describe('blood pressure', () => {
  it('110/95 on its own: worth watching, the bottom number, measure again (no panic)', () => {
    const e = explainReading('bp', { systolic: 110, diastolic: 95 }, { now })
    expect(e.level).toBe('watch')
    expect(e.band).toBe('high')
    expect(e.meaning[0].key).toBe('bp.meaning.high.bottom')
    expect(e.todo[0]).toBe('bp.todo.remeasure')
    expect(e.gauges).toHaveLength(2)
  })

  it('the same reading again after earlier high readings: see a doctor soon', () => {
    const e = explainReading('bp', { systolic: 112, diastolic: 96 }, { history: [{ systolic: 138, diastolic: 92 }], now })
    expect(e.level).toBe('soon')
    expect(e.todo[0]).toBe('bp.todo.bookDoctorWeeks')
    expect(e.pattern.key).toBe('pattern.repeated')
  })

  it('a one-off after normal readings says so', () => {
    const e = explainReading(
      'bp',
      { systolic: 142, diastolic: 88 },
      {
        history: [
          { systolic: 118, diastolic: 76 },
          { systolic: 122, diastolic: 80 },
        ],
        now,
      },
    )
    expect(e.pattern).toEqual({ key: 'pattern.oneOff', params: { count: 2 } })
    expect(e.level).toBe('watch')
  })

  it('severe readings and danger signs mean help now', () => {
    expect(explainReading('bp', { systolic: 185, diastolic: 100 }).level).toBe('now')
    expect(explainReading('bp', { systolic: 150, diastolic: 95 }, { symptoms: ['chestPain'] }).level).toBe('now')
    expect(explainReading('bp', { systolic: 165, diastolic: 102 }).level).toBe('soon')
  })

  it('healthy, raised and low', () => {
    expect(explainReading('bp', { systolic: 118, diastolic: 76 }).level).toBe('healthy')
    expect(explainReading('bp', { systolic: 134, diastolic: 80 }).level).toBe('watch')
    expect(bpBand({ systolic: 85, diastolic: 55 })).toBe('low')
    expect(explainReading('bp', { systolic: 85, diastolic: 55 }, { symptoms: ['fainting'] }).level).toBe('soon')
  })

  it('refuses impossible readings', () => {
    expect(cleanReading('bp', { systolic: 80, diastolic: 95 }).error).toBe('bpOrder')
    expect(cleanReading('bp', { systolic: 400, diastolic: 80 }).error).toBe('bpRange')
  })
})

describe('blood sugar', () => {
  it('converts mmol/L', () => {
    expect(toMgdl(5.5, 'mmol')).toBe(99)
    expect(cleanReading('sugar', { sugar: '7.8', unit: 'mmol', context: 'fasting' }).values).toEqual({ mgdl: 140, context: 'fasting' })
  })

  it('judges by when it was taken', () => {
    expect(sugarBand({ mgdl: 110, context: 'fasting' }).key).toBe('raised')
    expect(sugarBand({ mgdl: 110, context: 'random' }).key).toBe('healthy')
    expect(explainReading('sugar', { sugar: 130, context: 'fasting' }).level).toBe('soon')
    expect(explainReading('sugar', { sugar: 220, context: 'random' }).level).toBe('watch') // one random reading: test fasting first
    expect(explainReading('sugar', { sugar: 220, context: 'random' }, { history: [{ mgdl: 230, context: 'random' }] }).level).toBe('soon')
    expect(explainReading('sugar', { sugar: 320 }).level).toBe('now')
  })

  it('low sugar: eat now; very low or confused is urgent', () => {
    const e = explainReading('sugar', { sugar: 62 })
    expect(e.level).toBe('watch')
    expect(e.todo[0]).toBe('sugar.todo.eatNow')
    expect(explainReading('sugar', { sugar: 50 }).level).toBe('now')
    expect(explainReading('sugar', { sugar: 62 }, { symptoms: ['confused'] }).level).toBe('now')
  })
})

describe('BMI, waist, weight and pulse', () => {
  it('BMI with a healthy weight range for the height', () => {
    const e = explainReading('bmi', { weightKg: 82, heightCm: 170 })
    expect(e.values.bmi).toBe(28.4)
    expect(e.level).toBe('watch')
    expect(e.meaning[0].params).toMatchObject({ min: 53, max: 72 })
    expect(explainReading('bmi', { weightKg: 82, heightCm: 170 }, { profile: { pregnant: true } }).meaning[0].key).toBe('bmi.meaning.pregnant')
  })

  it('waist by height, or by sex when height is unknown', () => {
    expect(explainReading('waist', { waistCm: 90, heightCm: 170 }).band).toBe('raised')
    expect(explainReading('waist', { waistCm: 84, sex: 'female' }).band).toBe('raised')
    expect(explainReading('waist', { waistCm: 84 }).error).toBe('waistNeeds')
    expect(explainReading('waist', { waistCm: 110, heightCm: 170 }).level).toBe('watch')
  })

  it('weight change over the last months', () => {
    const history = [{ weightKg: 74, at: '2026-07-01T00:00:00Z' }]
    expect(explainReading('weight', { weightKg: 69 }, { history, now }).band).toBe('bigLoss')
    expect(explainReading('weight', { weightKg: 69 }, { history, now }).level).toBe('soon')
    expect(explainReading('weight', { weightKg: 69 }, { history, now, profile: { goal: 'weight' } }).level).toBe('healthy')
    expect(explainReading('weight', { weightKg: 74.5 }, { history, now }).band).toBe('steady')
    expect(explainReading('weight', { weightKg: 70 }, { now }).band).toBe('first')
  })

  it('resting pulse', () => {
    expect(explainReading('pulse', { pulse: 72 }).level).toBe('healthy')
    expect(explainReading('pulse', { pulse: 108 }).level).toBe('watch')
    expect(explainReading('pulse', { pulse: 130 }).level).toBe('soon')
    expect(explainReading('pulse', { pulse: 130 }, { symptoms: ['chestPain'] }).level).toBe('now')
  })

  it('places a value on its gauge', () => {
    const e = explainReading('bp', { systolic: 145, diastolic: 90 })
    expect(Math.round(gaugePct(e.gauges[0]))).toBe(50)
  })
})

describe('stored readings', async () => {
  const { toRow, toValues } = await import('./store')
  it('round-trips each kind through the table shape', () => {
    expect(toValues('bp', toRow('bp', { systolic: 110, diastolic: 95 }))).toEqual({ systolic: 110, diastolic: 95 })
    expect(toValues('sugar', toRow('sugar', { mgdl: 140, context: 'fasting' }))).toEqual({ mgdl: 140, context: 'fasting' })
    expect(toValues('waist', toRow('waist', { waistCm: 84, heightCm: null, sex: 'female' }))).toEqual({ waistCm: 84, heightCm: null, sex: 'female' })
    expect(toValues('bmi', toRow('bmi', { weightKg: 82, heightCm: 170 })).bmi).toBe(28.4)
  })
})

describe('every explanation has words', async () => {
  const en = (await import('@/i18n/locales/numbers.en.json')).default
  const has = (k) => typeof k.split('.').reduce((o, p) => o?.[p], en) === 'string'
  const check = (e) => {
    const keys = [
      ...e.meaning.map((m) => m.key),
      e.worry.key,
      e.explain.key,
      ...e.todo,
      ...e.tips,
      e.urgent?.key,
      ...e.gauges.map((g) => g.label),
      ...e.gauges.flatMap((g) => g.bands.map((b) => `${e.kind}.bands.${b.key}`)),
    ]
    if (e.pattern) keys.push(`${e.pattern.key}_one`, `${e.pattern.key}_other`)
    for (const k of keys.filter(Boolean)) expect(has(k), k).toBe(true)
    expect(has(`levels.${e.level}.title`)).toBe(true)
  }
  it('for a wide spread of readings, histories and symptoms', () => {
    const contexts = [{}, { symptoms: ['chestPain'] }, { symptoms: ['confused', 'fainting'] }]
    const histories = {
      bp: [[], [{ systolic: 150, diastolic: 95 }], [{ systolic: 115, diastolic: 75 }]],
      sugar: [[], [{ mgdl: 250, context: 'random' }], [{ mgdl: 90, context: 'fasting' }]],
    }
    let n = 0
    for (let s = 80; s <= 200; s += 10)
      for (let d = 50; d < s - 10 && d <= 125; d += 7)
        for (const history of histories.bp) for (const c of contexts) (check(explainReading('bp', { systolic: s, diastolic: d }, { ...c, history })), n++)
    for (const context of ['fasting', 'random', 'afterMeal'])
      for (let v = 40; v <= 420; v += 15)
        for (const history of histories.sugar) for (const c of contexts) (check(explainReading('sugar', { sugar: v, context }, { ...c, history })), n++)
    for (let w = 40; w <= 140; w += 8) (check(explainReading('bmi', { weightKg: w, heightCm: 168 })), n++)
    for (let w = 60; w <= 130; w += 6)
      for (const x of [{ heightCm: 165 }, { sex: 'male' }, { sex: 'female' }]) (check(explainReading('waist', { waistCm: w, ...x })), n++)
    for (let w = 60; w <= 90; w += 3)
      for (const profile of [{}, { goal: 'weight' }, { age: 70 }])
        (check(explainReading('weight', { weightKg: w }, { history: [{ weightKg: 75, at: '2026-08-01T00:00:00Z' }], profile, now })), n++)
    for (let p = 35; p <= 170; p += 5) for (const c of contexts) (check(explainReading('pulse', { pulse: p }, c)), n++)
    expect(n).toBeGreaterThan(800)
  })
})
