import { useCallback, useState } from 'react'
import { loadDiary, saveDiary } from '@/lib/scan/diary'
import { toIso } from '@/lib/mealPlan/storage'

const newId = () => `meal-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** The food diary for the signed-in member (Snap your plate and the food diary share it). */
export default function useDiary(userId) {
  const [entries, setEntries] = useState(() => loadDiary(userId))

  const commit = useCallback((fn) => setEntries((list) => saveDiary(userId, fn(list))), [userId])

  const add = useCallback(
    (entry) => {
      const id = newId()
      commit((list) => [{ ...entry, id }, ...list])
      return id
    },
    [commit],
  )

  const remove = useCallback((id) => commit((list) => list.filter((e) => e.id !== id)), [commit])

  /** Food diary: add one food or recipe to a meal on a day. */
  const addFood = useCallback(
    ({ date, slot, source, id, portion = 1 }) => {
      // Midday on that day keeps past entries in order; today uses the real time
      const now = new Date()
      const today = toIso(now)
      const time = date === today ? now.toISOString() : `${date}T12:00:00.000Z`
      return add({ date, slot, time, photo: null, manual: true, items: [{ source, id, portion }] })
    },
    [add],
  )

  const setPortion = useCallback(
    (entryId, index, portion) =>
      commit((list) => list.map((e) => (e.id === entryId ? { ...e, items: e.items.map((it, i) => (i === index ? { ...it, portion } : it)) } : e))),
    [commit],
  )

  /** Remove one item; the entry goes too once it's empty. */
  const removeItem = useCallback(
    (entryId, index) =>
      commit((list) => list.map((e) => (e.id === entryId ? { ...e, items: e.items.filter((_, i) => i !== index) } : e)).filter((e) => e.items.length > 0)),
    [commit],
  )

  return { entries, add, remove, addFood, setPortion, removeItem }
}
