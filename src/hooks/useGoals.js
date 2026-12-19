import { useCallback, useState } from 'react'
import { addEntry, loadGoals, newGoal, saveGoals } from '@/lib/goals/goals'

/** The member's health goals, saved on the device and synced. */
export default function useGoals(userId) {
  const [goals, setGoals] = useState(() => loadGoals(userId))

  const commit = useCallback(
    (fn) =>
      setGoals((prev) => {
        const next = fn(prev)
        saveGoals(userId, next)
        return next
      }),
    [userId],
  )

  /** Returns the new goal, or null if the form was incomplete. */
  const add = useCallback(
    (input) => {
      const goal = newGoal(input)
      if (goal) commit((prev) => [goal, ...prev])
      return goal
    },
    [commit],
  )

  const update = useCallback((id, value) => commit((prev) => prev.map((g) => (g.id === id ? addEntry(g, value) : g))), [commit])
  const setDone = useCallback((id, done) => commit((prev) => prev.map((g) => (g.id === id ? { ...g, done } : g))), [commit])
  const remove = useCallback((id) => commit((prev) => prev.filter((g) => g.id !== id)), [commit])

  return { goals, add, update, setDone, remove }
}
