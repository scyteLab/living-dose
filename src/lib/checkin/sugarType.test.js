import { describe, expect, it } from 'vitest'
import { cleanCheckin, fromRow } from './checkins'

describe('blood sugar: FBS or RBS', () => {
  it('keeps the test type and uses its own "high" line', () => {
    const fasting = cleanCheckin({ feeling: 'good', sugar: '130', sugarType: 'fasting' })
    expect(fasting.sugarType).toBe('fasting')
    expect(fasting.flags).toContain('sugarHighFasting')
    const random = cleanCheckin({ feeling: 'good', sugar: '130', sugarType: 'random' })
    expect(random.flags).not.toContain('sugarHigh')
    expect(cleanCheckin({ feeling: 'good', sugar: '210', sugarType: 'random' }).flags).toContain('sugarHigh')
  })
  it('treats a reading without a type as random, and no reading as no type', () => {
    expect(cleanCheckin({ feeling: 'good', sugar: '150' }).sugarType).toBe('random')
    expect(cleanCheckin({ feeling: 'good' }).sugarType).toBeNull()
  })
  it('round-trips through the server row', () => {
    const entry = cleanCheckin({ feeling: 'good', sugar: '99', sugarType: 'fasting' })
    expect(fromRow({ day: entry.date, sugar_mgdl: 99, sugar_type: 'fasting' }).sugarType).toBe('fasting')
    expect(fromRow({ day: entry.date, sugar_mgdl: 99 }).sugarType).toBe('random')
  })
})
