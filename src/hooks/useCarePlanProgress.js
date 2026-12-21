import { useCallback, useState } from 'react'
import { loadProgress, planProgress, saveProgress } from '@/lib/care/carePlan'

/** Which care plan steps the member has ticked, which suggested goals they added, and which plans they've opened. */
export default function useCarePlanProgress(userId) {
  const [progress, setProgress] = useState(() => loadProgress(userId))

  const change = useCallback(
    (apptId, fn) =>
      setProgress((prev) => {
        const next = { ...prev, [apptId]: fn(planProgress(prev, apptId)) }
        saveProgress(userId, next)
        return next
      }),
    [userId],
  )

  const toggleTask = useCallback((apptId, taskId) => change(apptId, (p) => ({ ...p, done: { ...p.done, [taskId]: !p.done[taskId] } })), [change])
  const markGoal = useCallback((apptId, type) => change(apptId, (p) => ({ ...p, goals: { ...p.goals, [type]: true } })), [change])
  const markSeen = useCallback((apptId) => change(apptId, (p) => ({ ...p, seen: new Date().toISOString() })), [change])

  return { progress, toggleTask, markGoal, markSeen }
}
