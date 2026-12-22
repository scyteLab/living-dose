import { describe, expect, it } from 'vitest'
import { RECIPES_BY_ID } from '@/data/recipes'
import { addMeasurement, bandFor, BANDS, checkMeasurement, emptyRecord, forget, lastWeek, loadCare, recipesFor, saveCare, setDay, trend } from './familyCare'

const now = new Date('2026-12-22T12:00:00Z')

describe('family profiles: guidance', () => {
  it('works out the age band from the birth year, or the household age group', () => {
    expect(bandFor({ ageGroup: 'child' }, 2026, now)).toBe('baby')
    expect(bandFor({ ageGroup: 'child' }, 2024, now)).toBe('toddler')
    expect(bandFor({ ageGroup: 'child' }, 2019, now)).toBe('child')
    expect(bandFor({ ageGroup: 'child' }, 2015, now)).toBe('preteen')
    expect(bandFor({ ageGroup: 'older' }, 1950, now)).toBe('older')
    expect(bandFor({ ageGroup: 'teen' }, '', now)).toBe('teen')
    expect(bandFor({ ageGroup: 'older' }, 'abc', now)).toBe('older')
    expect(BANDS.older.protein).toBeGreaterThan(BANDS.adult.protein)
  })

  it('suggests recipes without anything they must avoid, none for babies', () => {
    const list = recipesFor('child', ['fish', 'egg'])
    expect(list.length).toBe(7)
    for (const r of list) expect(r.contains ?? []).not.toEqual(expect.arrayContaining(['fish']))
    for (const r of list) expect(RECIPES_BY_ID[r.id].contains ?? []).not.toContain('egg')
    expect(recipesFor('baby')).toEqual([])
    expect(recipesFor('older').some((r) => r.tags.includes('heart') || r.tags.includes('diabetic'))).toBe(true)
  })
})

describe('family profiles: records', () => {
  it('checks measurements', () => {
    expect(checkMeasurement({ date: '2026-12-20', weightKg: '18.5', heightCm: '' }, '2026-12-22')).toBe(null)
    expect(checkMeasurement({ date: '2026-12-30', weightKg: 18 }, '2026-12-22')).toBe('date')
    expect(checkMeasurement({ date: '2026-12-20', weightKg: '', heightCm: '' }, '2026-12-22')).toBe('empty')
    expect(checkMeasurement({ date: '2026-12-20', weightKg: 900 }, '2026-12-22')).toBe('weight')
    expect(checkMeasurement({ date: '2026-12-20', heightCm: 20 }, '2026-12-22')).toBe('height')
  })

  it('keeps one measurement a day, newest first, and shows the change', () => {
    let r = emptyRecord()
    r = addMeasurement(r, { date: '2026-10-01', weightKg: '20', heightCm: '110' })
    r = addMeasurement(r, { date: '2026-12-01', weightKg: '21.4', heightCm: '' })
    r = addMeasurement(r, { date: '2026-12-01', weightKg: '21.2', heightCm: '' })
    expect(r.measurements.map((m) => m.date)).toEqual(['2026-12-01', '2026-10-01'])
    const t = trend(r, 'child')
    expect(t).toMatchObject({ change: 1.2, warning: null })
    expect(t.latestHeight.heightCm).toBe(110)
  })

  it('warns about weight loss: 5% in six months for older adults, any loss for children', () => {
    let older = emptyRecord()
    older = addMeasurement(older, { date: '2026-07-01', weightKg: '70' })
    older = addMeasurement(older, { date: '2026-12-01', weightKg: '66' })
    expect(trend(older, 'older').warning).toBe('olderLoss')
    let fine = addMeasurement(emptyRecord(), { date: '2026-07-01', weightKg: '70' })
    fine = addMeasurement(fine, { date: '2026-12-01', weightKg: '68' })
    expect(trend(fine, 'older').warning).toBe(null)
    let kid = addMeasurement(emptyRecord(), { date: '2026-10-01', weightKg: '20' })
    kid = addMeasurement(kid, { date: '2026-12-01', weightKg: '19.5' })
    expect(trend(kid, 'child').warning).toBe('childLoss')
  })

  it('tracks meals and water by day, and summarises the week', () => {
    let r = setDay(emptyRecord(), '2026-12-22', { meals: { breakfast: true } })
    r = setDay(r, '2026-12-22', { meals: { lunch: true }, water: 30 })
    expect(r.days['2026-12-22']).toEqual({ meals: { breakfast: true, lunch: true }, water: 12 })
    const week = lastWeek(r, '2026-12-22')
    expect(week).toHaveLength(7)
    expect(week.at(-1)).toEqual({ date: '2026-12-22', meals: 2, water: 12 })
    expect(week[0].date).toBe('2026-12-16')
  })

  it('saves per member and forgets a person completely', () => {
    const m = new Map()
    const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
    saveCare('u1', { kid: { notes: 'x' }, gran: { notes: 'y' } }, s)
    expect(Object.keys(loadCare('u1', s))).toEqual(['kid', 'gran'])
    expect(loadCare('u2', s)).toEqual({})
    expect(forget(loadCare('u1', s), 'kid')).toEqual({ gran: { notes: 'y' } })
  })
})
