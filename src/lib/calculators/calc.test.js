import { describe, expect, it } from 'vitest'
import { bmi, bodyFat, calories, fromRecord, healthyWeight, waistCheck, water } from './calc'

describe('health calculators', () => {
  it('works out BMI and its band', () => {
    expect(bmi({ heightCm: 170, weightKg: 65 })).toEqual({ value: 22.5, band: 'healthy' })
    expect(bmi({ heightCm: 160, weightKg: 80 }).band).toBe('obese')
    expect(bmi({ heightCm: 170, weightKg: 50 }).band).toBe('under')
    expect(bmi({ heightCm: 40, weightKg: 65 })).toBeNull()
  })

  it('gives the healthy weight range and how far away someone is', () => {
    const r = healthyWeight({ heightCm: 170, weightKg: 82 })
    expect(r).toMatchObject({ min: 53, max: 72, position: 'above', toGo: 10 })
    expect(healthyWeight({ heightCm: 170 }).position).toBeNull()
  })

  it('uses Mifflin-St Jeor for calories, with a safe floor when losing weight', () => {
    // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
    const r = calories({ heightCm: 175, weightKg: 70, age: 30, sex: 'male', activity: 'moderate' })
    expect(r.bmr).toBe(1650)
    expect(r.keep).toBe(2550)
    const small = calories({ heightCm: 150, weightKg: 45, age: 70, sex: 'female', activity: 'low', goal: 'lose' })
    expect(small.target).toBeGreaterThanOrEqual(1200)
    expect(calories({ heightCm: 175, weightKg: 70, age: 30 })).toBeNull()
  })

  it('suggests water in litres and glasses', () => {
    expect(water({ weightKg: 70 })).toEqual({ litres: 2.5, glasses: 10 })
    expect(water({ weightKg: 70, stage: 'breastfeeding' }).litres).toBeGreaterThan(3)
    expect(water({ weightKg: 40 }).litres).toBe(1.5)
  })

  it('uses the US Navy method for body fat', () => {
    const man = bodyFat({ heightCm: 178, waistCm: 90, neckCm: 38, sex: 'male' })
    expect(man.value).toBeGreaterThan(15)
    expect(man.value).toBeLessThan(22)
    const woman = bodyFat({ heightCm: 165, waistCm: 80, neckCm: 33, hipCm: 100, sex: 'female' })
    expect(woman.value).toBeGreaterThan(25)
    expect(woman.value).toBeLessThan(38)
    expect(bodyFat({ heightCm: 165, waistCm: 80, neckCm: 33, sex: 'female' })).toBeNull()
  })

  it('checks waist against half of height', () => {
    expect(waistCheck({ heightCm: 170, waistCm: 80 })).toEqual({ value: 0.47, band: 'healthy', aim: 85 })
    expect(waistCheck({ heightCm: 170, waistCm: 105 }).band).toBe('high')
  })

  it('fills from the health check, including imperial answers', () => {
    const r = fromRecord({
      answers: { about: { age: '45', sex: 'female', pregnant: 0 }, body: { cm: '165', kg: '72', waist: '88' }, activity: { minutes: 150 } },
    })
    expect(r).toEqual({ heightCm: 165, weightKg: 72, waistCm: 88, age: 45, sex: 'female', activity: 'moderate', activeMinutes: 21 })
    expect(fromRecord({ answers: { body: { unit: 'imperial', ft: 5, inch: 6, lb: 154 } } }).weightKg).toBeCloseTo(69.9, 1)
    expect(fromRecord(null)).toEqual({})
  })
})
