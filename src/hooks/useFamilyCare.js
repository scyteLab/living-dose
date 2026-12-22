import { useCallback, useState } from 'react'
import { loadHousehold, saveHousehold } from '@/lib/account/settings'
import { forget, loadCare, recordOf, saveCare } from '@/lib/familyCare/familyCare'

/** The people a member looks after (from Account → Household) and what's recorded for each. */
export default function useFamilyCare(userId) {
  const [members, setMembers] = useState(() => loadHousehold(userId))
  const [care, setCare] = useState(() => loadCare(userId))

  const record = useCallback((memberId) => recordOf(care, memberId), [care])

  /** Change one person's record: fn(record) → new record. */
  const update = useCallback(
    (memberId, fn) =>
      setCare((prev) => {
        const next = { ...prev, [memberId]: fn(recordOf(prev, memberId)) }
        saveCare(userId, next)
        return next
      }),
    [userId],
  )

  /** Remove a person from the household and delete everything recorded for them. */
  const remove = useCallback(
    (memberId) => {
      const nextMembers = loadHousehold(userId).filter((m) => m.id !== memberId)
      saveHousehold(userId, nextMembers)
      setMembers(nextMembers)
      setCare((prev) => {
        const next = forget(prev, memberId)
        saveCare(userId, next)
        return next
      })
    },
    [userId],
  )

  return { members, record, update, remove }
}
