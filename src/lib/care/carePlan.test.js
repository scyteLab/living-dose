import { describe, expect, it } from 'vitest'
import { cleanPlan, followUpDate, followUpState, goalFromSuggestion, hasPlanSections, isNewPlan, planTasks, plansFrom } from './carePlan'

const summary = (extra = {}) => ({
  summary: 'We talked about your blood pressure.',
  nextSteps: ['Walk 20 minutes daily', 'Cut seasoning cubes'],
  followUp: '4weeks',
  writtenAt: '2027-01-04T10:00:00.000Z',
  plan: {},
  ...extra,
})
const appt = (id, start, extra = {}) => ({ id, professionalId: 'p1', start, status: 'completed', ...extra })

describe('care plans', () => {
  it('keeps only allowed, sensible sections', () => {
    const plan = cleanPlan({
      nutrition: '  Less salt, more vegetables.  ',
      activity: '',
      mealFocus: ['lowSalt', 'lowSalt', 'candy'],
      monitor: ['bp', 'steps'],
      tests: ['Fasting blood sugar', ' ', 'Lipid profile'],
      goals: [
        { type: 'bp', targetSys: '130', targetDia: '85' },
        { type: 'weight', target: '500' },
        { type: 'water', target: 8 },
        { type: 'water', target: 10 },
      ],
      hacker: 'x',
    })
    expect(plan).toEqual({
      nutrition: 'Less salt, more vegetables.',
      mealFocus: ['lowSalt'],
      monitor: ['bp'],
      tests: ['Fasting blood sugar', 'Lipid profile'],
      goals: [
        { type: 'bp', targetSys: 130, targetDia: 85 },
        { type: 'water', target: 8 },
      ],
    })
    expect(hasPlanSections(cleanPlan({}))).toBe(false)
  })

  it('works out the follow-up date and whether it is due or booked', () => {
    const a = appt('a1', '2027-01-04T09:00:00.000Z', { summary: summary() })
    expect(followUpDate(a.summary).toISOString().slice(0, 10)).toBe('2027-02-01')
    expect(followUpState(a, [a], new Date('2027-01-20')).state).toBe('later')
    expect(followUpState(a, [a], new Date('2027-01-30')).state).toBe('due')
    const next = appt('a2', '2027-01-31T09:00:00.000Z', { status: 'booked' })
    expect(followUpState(a, [a, next], new Date('2027-01-30')).state).toBe('booked')
    expect(followUpState({ ...a, summary: summary({ followUp: null }) }).state).toBe('none')
  })

  it('lists next steps and tests as tasks', () => {
    const tasks = planTasks(summary({ plan: { tests: ['Fasting blood sugar'] } }))
    expect(tasks.map((x) => x.id)).toEqual(['step-0', 'step-1', 'test-0'])
  })

  it('orders plans newest first and spots ones not yet opened', () => {
    const older = appt('a1', '2027-01-04', { summary: summary({ writtenAt: '2027-01-04T10:00:00Z' }) })
    const newer = appt('a2', '2027-02-04', { summary: summary({ writtenAt: '2027-02-04T10:00:00Z' }) })
    expect(plansFrom([older, appt('a3', '2027-03-01'), newer]).map((a) => a.id)).toEqual(['a2', 'a1'])
    expect(isNewPlan(newer, {})).toBe(true)
    expect(isNewPlan(newer, { a2: { seen: '2027-02-05T00:00:00Z' } })).toBe(false)
    expect(isNewPlan(newer, { a2: { seen: '2027-02-01T00:00:00Z' } })).toBe(true)
  })

  it('turns suggested goals into health goals, due at the follow-up', () => {
    const s = summary()
    expect(goalFromSuggestion({ type: 'bp', targetSys: 130, targetDia: 85 }, s)).toMatchObject({
      type: 'bp',
      target: { sys: 130, dia: 85 },
      deadline: '2027-02-01',
    })
    expect(goalFromSuggestion({ type: 'water', target: 8 }, s)).toMatchObject({ type: 'water', target: 8, deadline: null })
    expect(goalFromSuggestion({ type: 'weight', target: 75 }, s)).toBeNull()
    expect(goalFromSuggestion({ type: 'weight', target: 75 }, s, { value: 82 })).toMatchObject({ start: 82, target: 75 })
  })
})
