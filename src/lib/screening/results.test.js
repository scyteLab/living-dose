import { describe, expect, it } from 'vitest'
import { bmiOf, canRegister, checkResults, flagsFor, suggestReferral } from './results'

describe('screening results', () => {
  it('checks what the clinic worker types', () => {
    expect(checkResults({ systolic: '128', diastolic: '82', sugar: '96', sugarType: 'fasting', weightKg: '70', heightCm: '170' }).errors).toEqual({})
    expect(checkResults({ systolic: '400' }).errors.systolic).toBe('range')
    expect(checkResults({ systolic: '130' }).errors.diastolic).toBe('pair')
    expect(checkResults({ systolic: '80', diastolic: '90' }).errors.diastolic).toBe('order')
    expect(checkResults({}).errors.form).toBe('empty')
    expect(checkResults({ sugar: '150' }).values.sugarType).toBe('random')
  })

  it('flags blood pressure', () => {
    expect(flagsFor({ systolic: 120, diastolic: 78 })).toEqual([])
    expect(flagsFor({ systolic: 134, diastolic: 80 })).toEqual(['bpRaised'])
    expect(flagsFor({ systolic: 150, diastolic: 95 })).toEqual(['bpHigh'])
    expect(flagsFor({ systolic: 185, diastolic: 100 })).toEqual(['bpSevere'])
    expect(flagsFor({ systolic: 85, diastolic: 55 })).toEqual(['bpLow'])
  })

  it('flags blood sugar, fasting and random', () => {
    expect(flagsFor({ sugar: 110, sugarType: 'fasting' })).toEqual(['sugarRaised'])
    expect(flagsFor({ sugar: 130, sugarType: 'fasting' })).toEqual(['sugarHigh'])
    expect(flagsFor({ sugar: 150, sugarType: 'random' })).toEqual([])
    expect(flagsFor({ sugar: 210, sugarType: 'random' })).toEqual(['sugarHigh'])
    expect(flagsFor({ sugar: 320, sugarType: 'random' })).toEqual(['sugarVeryHigh'])
    expect(flagsFor({ sugar: 60, sugarType: 'random' })).toEqual(['sugarLow'])
  })

  it('works out BMI and flags it', () => {
    expect(bmiOf({ weightKg: 70, heightCm: 170 })).toBe(24.2)
    expect(flagsFor({ weightKg: 95, heightCm: 170 })).toEqual(['bmiObese'])
    expect(flagsFor({ weightKg: 50, heightCm: 175 })).toEqual(['bmiUnder'])
  })

  it('suggests the right referral', () => {
    expect(suggestReferral([])).toBe('none')
    expect(suggestReferral(['bmiOver'])).toBe('dietitian')
    expect(suggestReferral(['bpHigh', 'bmiOver'])).toBe('doctor')
    expect(suggestReferral(['sugarVeryHigh'])).toBe('urgent')
  })

  it('knows when registration is open', () => {
    const e = { status: 'open', date: '2026-12-30', capacity: 2, registered: 1 }
    expect(canRegister(e, '2026-12-22')).toBe(true)
    expect(canRegister({ ...e, registered: 2 }, '2026-12-22')).toBe(false)
    expect(canRegister({ ...e, date: '2026-12-01' }, '2026-12-22')).toBe(false)
    expect(canRegister({ ...e, status: 'closed' }, '2026-12-22')).toBe(false)
  })
})
