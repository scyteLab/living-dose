import { describe, expect, it } from 'vitest'
import { isSectionComplete, levelForMinutes, missingParts, validBp } from './sections'

const history = { conditions: ['none'], highSugar: 0, bpMeds: 0, family: 0 }

describe('health check: review fixes', () => {
  it('lets people leave blood pressure blank (it is optional)', () => {
    expect(validBp({ systolic: '', diastolic: '' })).toBe(true)
    expect(isSectionComplete('history', { history })).toBe(true)
    expect(validBp({ systolic: '120', diastolic: '' })).toBe(false)
    expect(validBp({ systolic: '120', diastolic: '80' })).toBe(true)
  })

  it('says exactly what is still unanswered', () => {
    expect(missingParts('history', { history: { conditions: [], systolic: '130' } })).toEqual([
      'history.conditions',
      'history.bpTitle',
      'history.questions.highSugar.title',
      'history.questions.bpMeds.title',
      'history.questions.family.title',
    ])
    expect(missingParts('history', { history })).toEqual([])
    expect(missingParts('activity', { activity: { sleepHours: 7 } })).toEqual(['activity.level', 'activity.strength'])
    expect(missingParts('about', { about: { age: '30', sex: 'female' } })).toEqual(['about.pregnant'])
  })

  it('turns old minute answers into everyday activity levels', () => {
    expect([0, 70, 180, 400, null].map(levelForMinutes)).toEqual(['sitting', 'light', 'moderate', 'active', null])
  })
})
