import { describe, expect, it } from 'vitest'
import { addEntry, currentValue, deadlineIn, goalStatus, habitDays, needsUpdate, newGoal } from './goals'

const jan1 = new Date(2027, 0, 1, 10)
const at = (m, d) => new Date(2027, m, d, 10)

describe('health goals', () => {
  it('makes goals from the form and rejects incomplete ones', () => {
    expect(newGoal({ type: 'weight', start: '82', target: '75', deadline: '2027-04-01' }, jan1)).toMatchObject({
      type: 'weight',
      start: 82,
      target: 75,
      entries: [{ date: '2027-01-01', value: 82 }],
    })
    expect(newGoal({ type: 'weight', target: '75' }, jan1)).toBeNull()
    expect(newGoal({ type: 'bp', targetSys: '130', targetDia: '85' }, jan1)).toMatchObject({ target: { sys: 130, dia: 85 }, start: null })
    expect(newGoal({ type: 'water', target: '8' }, jan1)).toMatchObject({ target: 8 })
    expect(newGoal({ type: 'custom', title: '  ' })).toBeNull()
    expect(newGoal({ type: 'custom', title: 'Stop adding salt at the table' }).title).toBe('Stop adding salt at the table')
  })

  it('tracks a weight-loss goal against time', () => {
    let g = newGoal({ type: 'weight', start: 82, target: 76, deadline: '2027-03-31' }, jan1)
    g = addEntry(g, 79, at(1, 10))
    const s = goalStatus(g, { now: at(1, 10) })
    expect(s.progress).toBeCloseTo(0.5)
    expect(s.state).toBe('onTrack')
    expect(goalStatus(addEntry(g, 81.5, at(1, 20)), { now: at(1, 20) }).state).toBe('behind')
    expect(goalStatus(addEntry(g, 75.8, at(2, 1)), { now: at(2, 1) }).state).toBe('achieved')
  })

  it('works for gaining weight too', () => {
    const g = addEntry(newGoal({ type: 'weight', start: 50, target: 56 }, jan1), 53, at(0, 20))
    expect(goalStatus(g, { now: at(0, 20) }).progress).toBeCloseTo(0.5)
  })

  it('uses the latest check-in reading for blood pressure and sugar', () => {
    const g = newGoal({ type: 'bp', targetSys: 130, targetDia: 85, startSys: 150, startDia: 95, deadline: '2027-06-01' }, jan1)
    const checkins = [{ date: '2027-01-15', bp: { systolic: 128, diastolic: 84 } }]
    expect(currentValue(g, checkins).value).toEqual({ sys: 128, dia: 84 })
    expect(goalStatus(g, { checkins, now: at(0, 15) }).state).toBe('achieved')
    const sugar = newGoal({ type: 'sugar', start: 140, target: 100 }, jan1)
    expect(goalStatus(sugar, { checkins: [{ date: '2027-01-10', sugar: 120 }], now: at(0, 10) }).progress).toBeCloseTo(0.5)
  })

  it('counts days a habit goal was met this week', () => {
    const g = newGoal({ type: 'water', target: 8 }, jan1)
    const habits = { '2027-01-07': { water: 8 }, '2027-01-06': { water: 9 }, '2027-01-05': { water: 3 }, '2026-12-30': { water: 8 } }
    expect(habitDays(g, habits, at(0, 7))).toBe(2)
    expect(goalStatus(g, { habits, now: at(0, 7) })).toMatchObject({ current: 8, days: 2, state: 'started' })
  })

  it('marks missed deadlines and finished custom goals', () => {
    const g = newGoal({ type: 'custom', title: 'Walk to church', deadline: '2027-01-10' }, jan1)
    expect(goalStatus(g, { now: at(0, 20) }).state).toBe('overdue')
    expect(goalStatus({ ...g, done: true }, { now: at(0, 20) }).state).toBe('achieved')
  })

  it('asks for an update after a week without one', () => {
    const g = newGoal({ type: 'weight', start: 82, target: 76 }, jan1)
    expect(needsUpdate(g, { now: at(0, 5) })).toBe(false)
    expect(needsUpdate(g, { now: at(0, 9) })).toBe(true)
    expect(needsUpdate(newGoal({ type: 'water', target: 8 }, jan1), { now: at(1, 1) })).toBe(false)
  })

  it('offers deadline shortcuts', () => {
    expect(deadlineIn(3, jan1)).toBe('2027-04-01')
  })
})
