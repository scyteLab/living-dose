import { describe, expect, it } from 'vitest'
import { FOODS_BY_ID } from '@/data/foods'
import { DEFAULT_SETTINGS } from '@/lib/mealPlan/generate'
import { buildWeekPlan } from '@/lib/mealPlan/week'
import { dailyTargets } from '@/lib/mealPlan/targets'
import { dayLog, diaryRowsOn, isSugaryDrink, lastSevenDays, planMealsOn, recentFoods, sumRows, weekReport } from './foodDiary'

const targets = { ...dailyTargets(null, []), kcal: 2000, fibre: 30, saltMax: 5 }
const entry = (date, id, portion = 1, extra = {}) => ({
  id: `e-${date}-${id}`,
  date,
  slot: 'lunch',
  time: `${date}T12:00:00.000Z`,
  photo: null,
  manual: true,
  items: [{ source: 'food', id, portion }],
  ...extra,
})

describe('food diary', () => {
  it('spots sugary drinks', () => {
    expect(isSugaryDrink(FOODS_BY_ID['soft-drink'])).toBe(true)
    expect(isSugaryDrink(FOODS_BY_ID['zobo-plain'])).toBe(false)
    expect(isSugaryDrink(FOODS_BY_ID['jollof-rice'])).toBe(false)
  })

  it('puts drinks added by hand under Drinks, and scales by portion', () => {
    const rows = diaryRowsOn('2027-01-05', [entry('2027-01-05', 'malt'), entry('2027-01-05', 'jollof-rice', 1.5), entry('2027-01-04', 'eba')])
    expect(rows.map((r) => r.slot)).toEqual(['drink', 'lunch'])
    expect(sumRows(rows).kcal).toBe(230 + 525)
  })

  it('includes meal-plan meals ticked as eaten', () => {
    const weekStart = '2027-01-04' // a Monday
    const store = { settings: DEFAULT_SETTINGS, weeks: { [weekStart]: { overrides: {}, eaten: { '1.lunch': true }, checked: {} } } }
    const plan = buildWeekPlan({ seed: 'u1', weekStart, settings: DEFAULT_SETTINGS, targets })
    const rows = planMealsOn('2027-01-05', { seed: 'u1', store, targets })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'plan', slot: 'lunch', recipeId: plan.days[1].meals.lunch.recipeId })
    expect(planMealsOn('2027-01-06', { seed: 'u1', store, targets })).toEqual([])
  })

  it('builds a day grouped by meal', () => {
    const day = dayLog('2027-01-05', {
      entries: [entry('2027-01-05', 'soft-drink'), entry('2027-01-05', 'efo-riro')],
      seed: 'u1',
      store: { settings: DEFAULT_SETTINGS, weeks: {} },
      targets,
    })
    expect(day.bySlot.drink).toHaveLength(1)
    expect(day.bySlot.lunch).toHaveLength(1)
    expect(day.sugaryDrinks).toBe(1)
  })

  it('writes a weekly report with kind tips', () => {
    const store = { settings: DEFAULT_SETTINGS, weeks: {} }
    const dates = lastSevenDays(new Date(2027, 0, 7))
    expect(dates[0]).toBe('2027-01-01')
    const entries = dates.slice(2).flatMap((d) => [entry(d, 'soft-drink'), entry(d, 'noodles', 2), entry(d, 'suya')])
    const days = dates.map((d) => dayLog(d, { entries, seed: 'u1', store, targets }))
    const r = weekReport(days, targets)
    expect(r.daysLogged).toBe(5)
    expect(r.sugaryDrinks).toBe(5)
    expect(r.tips).toEqual(expect.arrayContaining(['sugaryDrinks', 'salt', 'veg', 'fibre']))
    expect(r.tips).not.toContain('logMore')
    expect(r.topFoods[0].count).toBe(5)
    expect(r.perDay).toHaveLength(7)
  })

  it('asks for more logging when there are few days, and praises a good week', () => {
    const store = { settings: DEFAULT_SETTINGS, weeks: {} }
    const dates = lastSevenDays(new Date(2027, 0, 7))
    const one = weekReport(
      dates.map((d) => dayLog(d, { entries: [entry(dates[6], 'banana')], seed: 'u1', store, targets })),
      targets,
    )
    expect(one.tips).toContain('logMore')
    const good = dates.flatMap((d) => [
      entry(d, 'efo-riro', 2),
      entry(d, 'beans-porridge', 2),
      entry(d, 'okra-soup'),
      entry(d, 'orange'),
      entry(d, 'yam-boiled', 2),
      entry(d, 'zobo-plain'),
    ])
    const report = weekReport(
      dates.map((d) => dayLog(d, { entries: good, seed: 'u1', store, targets: { ...targets, saltMax: 8 } })),
      { ...targets, saltMax: 8 },
    )
    expect(report.tips).toEqual(['great'])
  })

  it('remembers recent foods for "Add again"', () => {
    const r = recentFoods([entry('2027-01-05', 'malt'), entry('2027-01-06', 'eba'), entry('2027-01-07', 'malt')])
    expect(r).toEqual([
      { source: 'food', id: 'malt' },
      { source: 'food', id: 'eba' },
    ])
  })
})
