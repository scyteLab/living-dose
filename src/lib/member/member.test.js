import { describe, expect, it } from 'vitest'
import { expectedMeals, expectedWater, nextStep } from './nextStep'
import { leadGoal, recommendations } from './recommend'
import { ARTICLE_FOR_PRIORITY } from '@/data/articles'

const at = (h, m = 0) => new Date(2026, 11, 19, h, m)
const base = {
  hasRecord: true,
  fullCheck: 'ok',
  checkin: { date: '2026-12-19' },
  urgent: false,
  nextAppt: null,
  planSeen: true,
  water: 8,
  mealsDone: 3,
  now: at(22),
}

describe('nextStep', () => {
  it('asks a brand-new member for the health check first', () => {
    expect(nextStep({ ...base, hasRecord: false, checkin: null, planSeen: false, water: 0, mealsDone: 0, now: at(10) }).id).toBe('healthCheck')
  })

  it('puts a warning sign before everything else', () => {
    expect(nextStep({ ...base, hasRecord: false, urgent: true }).id).toBe('urgent')
  })

  it('shows a consultation that is about to start', () => {
    const appt = { id: 'a1', start: new Date(at(15, 20)).toISOString() }
    expect(nextStep({ ...base, nextAppt: appt, now: at(15) })).toMatchObject({ id: 'joinAppt', to: '/care/appointments/a1' })
    expect(nextStep({ ...base, nextAppt: appt, now: at(9) }).id).not.toBe('joinAppt')
  })

  it('then the daily check-in, the 4-weekly re-check and the meal plan', () => {
    expect(nextStep({ ...base, checkin: null }).id).toBe('checkin')
    expect(nextStep({ ...base, fullCheck: 'due' }).id).toBe('retake')
    expect(nextStep({ ...base, planSeen: false }).id).toBe('plan')
  })

  it('nudges water and meals only when behind for the time of day', () => {
    expect(nextStep({ ...base, water: 1, now: at(14) }).id).toBe('water')
    expect(nextStep({ ...base, water: 1, mealsDone: 0, now: at(8) }).id).toBe('allDone')
    expect(nextStep({ ...base, mealsDone: 0, now: at(13) }).id).toBe('logMeal')
    expect(nextStep(base).id).toBe('allDone')
    expect(nextStep({ ...base, goalNeedsUpdate: true }).id).toBe('goalUpdate')
  })

  it('points to a new care plan and a follow-up that is due', () => {
    expect(nextStep({ ...base, hasRecord: false, newPlan: { id: 'LC-1' } })).toMatchObject({ id: 'newPlan', to: '/care/appointments/LC-1#plan' })
    expect(nextStep({ ...base, followUpDue: { professionalId: 'p1' } })).toMatchObject({ id: 'followUp', to: '/care/p1' })
    expect(nextStep({ ...base, checkin: null, followUpDue: { professionalId: 'p1' } }).id).toBe('checkin')
  })

  it('expects a sensible amount by each hour', () => {
    expect(expectedWater(8)).toBe(0)
    expect(expectedWater(21)).toBe(8)
    expect(expectedMeals(10)).toBe(0)
    expect(expectedMeals(22)).toBe(3)
  })
})

describe('recommendations', () => {
  it('leads with a health condition when one is picked', () => {
    expect(leadGoal(['eat', 'sugar'])).toBe('sugar')
    expect(leadGoal([])).toBeNull()
  })

  it('suggests the health check, an expert and an article for new members', () => {
    const r = recommendations(['mind'])
    expect(r.assessment).toBe('healthCheck')
    expect(r.expert).toBe('psychologist')
    expect(r.article.slug).toBe('talking-about-feelings')
  })

  it('uses health check priorities once there is a result', () => {
    const id = Object.keys(ARTICLE_FOR_PRIORITY)[0]
    const r = recommendations(['sugar'], { results: { priorities: [{ id }] } })
    expect(r.assessment).toBe('checkin')
    expect(r.article.slug).toBe(ARTICLE_FOR_PRIORITY[id])
  })

  it('always returns a real article', () => {
    expect(recommendations().article?.slug).toBeTruthy()
  })
})
