import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildWeekPlan } from '@/lib/mealPlan/week'
import { addDays, loadPlanStore, savePlanStore, toIso, weekStartOf } from '@/lib/mealPlan/storage'
import { dailyTargets } from '@/lib/mealPlan/targets'
import { loadLatestResult } from '@/lib/healthCheck/storage'

/**
 * Everything the Plan page needs: targets from the latest health check,
 * this week's (or next week's) plan with the person's swaps applied,
 * and actions to swap, mark as eaten, tick the shopping list and change settings.
 */
export default function useMealPlan(user) {
  const userId = user.id
  const goals = user.user_metadata?.goals ?? []
  const [record, setRecord] = useState(undefined) // undefined while loading
  const [store, setStore] = useState(() => loadPlanStore(userId))
  const [weekOffset, setWeekOffset] = useState(0)

  useEffect(() => {
    let alive = true
    loadLatestResult(userId)
      .then((r) => alive && setRecord(r ?? null))
      .catch(() => alive && setRecord(null))
    return () => {
      alive = false
    }
  }, [userId])

  useEffect(() => {
    savePlanStore(userId, store)
  }, [userId, store])

  const weekStart = addDays(weekStartOf(), weekOffset * 7)
  const week = store.weeks[weekStart] ?? { overrides: {}, eaten: {}, checked: {} }
  const goalsKey = goals.join(',')
  const targets = useMemo(() => dailyTargets(record ?? null, goalsKey ? goalsKey.split(',') : []), [record, goalsKey])

  const plan = useMemo(() => {
    if (record === undefined) return null
    return buildWeekPlan({
      seed: userId,
      weekStart,
      settings: store.settings,
      targets,
      week: { overrides: week.overrides, kept: week.kept, shuffle: week.shuffle },
    })
  }, [record, userId, weekStart, store.settings, targets, week.overrides, week.kept, week.shuffle])

  const updateWeek = useCallback(
    (fn) =>
      setStore((s) => {
        const current = s.weeks[weekStart] ?? { overrides: {}, eaten: {}, checked: {} }
        return { ...s, weeks: { ...s.weeks, [weekStart]: fn(current) } }
      }),
    [weekStart],
  )

  const swap = useCallback(
    (dayIndex, slot, recipeId) => updateWeek((w) => ({ ...w, overrides: { ...w.overrides, [`${dayIndex}.${slot}`]: recipeId } })),
    [updateWeek],
  )

  const undoSwap = useCallback(
    (dayIndex, slot) =>
      updateWeek((w) => {
        const overrides = { ...w.overrides }
        delete overrides[`${dayIndex}.${slot}`]
        return { ...w, overrides }
      }),
    [updateWeek],
  )

  // A fresh week from the same rules. Days already gone and meals marked as eaten stay as they were.
  const shuffleWeek = useCallback(() => {
    if (!plan) return
    const todayIso = toIso(new Date())
    updateWeek((w) => {
      const kept = {}
      const overrides = {}
      plan.days.forEach((day, d) => {
        for (const [slot, meal] of Object.entries(day.meals)) {
          const k = `${d}.${slot}`
          if (!meal || !(day.date < todayIso || w.eaten[k])) continue
          if (meal.swapped) overrides[k] = meal.recipeId
          else kept[k] = meal.recipeId
        }
      })
      return { ...w, kept, overrides, shuffle: (w.shuffle ?? 0) + 1 }
    })
  }, [plan, updateWeek])

  const toggleEaten = useCallback(
    (dayIndex, slot) =>
      updateWeek((w) => {
        const k = `${dayIndex}.${slot}`
        return { ...w, eaten: { ...w.eaten, [k]: !w.eaten[k] } }
      }),
    [updateWeek],
  )

  const toggleChecked = useCallback((key) => updateWeek((w) => ({ ...w, checked: { ...w.checked, [key]: !w.checked[key] } })), [updateWeek])
  const resetChecked = useCallback(() => updateWeek((w) => ({ ...w, checked: {} })), [updateWeek])

  // New settings rebuild the plan, so swaps no longer apply; eaten marks are kept
  const updateSettings = useCallback(
    (settings) =>
      setStore((s) => ({
        ...s,
        settings,
        weeks: Object.fromEntries(Object.entries(s.weeks).map(([k, w]) => [k, { ...w, overrides: {}, kept: {} }])),
      })),
    [],
  )

  // "What's in my kitchen": the list itself; it shapes the plan only once they ask
  const setKitchen = useCallback((kitchen) => setStore((s) => ({ ...s, kitchen })), [])
  const planFromKitchen = useCallback(
    (on) => updateSettings({ ...store.settings, kitchen: on ? { items: store.kitchen.items, basics: store.kitchen.basics } : null }),
    [store.settings, store.kitchen, updateSettings],
  )

  return {
    loading: record === undefined,
    record,
    targets,
    plan,
    settings: store.settings,
    store,
    week,
    weekStart,
    weekOffset,
    setWeekOffset,
    swap,
    undoSwap,
    shuffleWeek,
    toggleEaten,
    toggleChecked,
    resetChecked,
    updateSettings,
    kitchen: store.kitchen,
    setKitchen,
    planFromKitchen,
  }
}
