/**
 * For professionals: their clients (members they've had consultations with) and
 * their earnings. Built from the professional's own appointments, so they only
 * ever see their own clients.
 */
import { followUpState } from '@/lib/care/carePlan'

const ended = (a, now) => new Date(a.start).getTime() + a.minutes * 60_000 < now.getTime()
const byStart = (a, b) => a.start.localeCompare(b.start)

/** One row per member, most active first. */
export function clientsFrom(appointments = [], now = new Date()) {
  const groups = new Map()
  for (const a of appointments) {
    if (!a.userId) continue
    if (!groups.has(a.userId)) groups.set(a.userId, [])
    groups.get(a.userId).push(a)
  }
  const clients = [...groups.entries()].map(([userId, list]) => {
    const sorted = [...list].sort(byStart)
    const kept = sorted.filter((a) => a.status !== 'cancelled')
    const past = kept.filter((a) => ended(a, now))
    const next = kept.find((a) => a.status === 'booked' && !ended(a, now)) ?? null
    const withPlans = sorted.filter((a) => a.summary)
    const latestPlan = withPlans.at(-1) ?? null
    const follow = latestPlan ? followUpState(latestPlan, sorted, now) : { state: 'none' }
    const named = [...sorted].reverse().find((a) => a.memberName)
    return {
      userId,
      name: named?.memberName ?? null,
      consultations: kept.length,
      completed: kept.filter((a) => a.status === 'completed').length,
      last: past.at(-1) ?? null,
      next,
      latestPlan,
      followUpDue: follow.state === 'due',
      summaryDue: past.some((a) => !a.summary && a.status !== 'no_show'),
      sharesResults: kept.some((a) => a.shareResults),
    }
  })
  // Soonest next consultation first, then the most recently seen
  return clients.sort((a, b) => {
    if (a.next && b.next) return byStart(a.next, b.next)
    if (a.next) return -1
    if (b.next) return 1
    return (b.last?.start ?? '').localeCompare(a.last?.start ?? '')
  })
}

/** Search by name or booking reference. */
export function searchClients(clients, query) {
  const q = query.trim().toLowerCase()
  if (!q) return clients
  return clients.filter((c) => (c.name ?? '').toLowerCase().includes(q) || [c.last?.id, c.next?.id].some((id) => id?.toLowerCase().includes(q)))
}

/** A client's consultations, newest first. */
export const clientHistory = (appointments, userId) => appointments.filter((a) => a.userId === userId).sort((a, b) => b.start.localeCompare(a.start))

const monthKey = (iso) => {
  // Months in Lagos time
  const d = new Date(new Date(iso).getTime() + 60 * 60_000)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function lastMonths(count, now = new Date()) {
  const out = []
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  for (let i = 0; i < count; i++) {
    out.unshift(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
    d.setUTCMonth(d.getUTCMonth() - 1)
  }
  return out
}

/**
 * Earnings by month. "Earned" is the fee of consultations that took place
 * (completed); "booked" is the fee of ones still to come.
 */
export function earnings(appointments = [], now = new Date(), months = 6) {
  const keys = lastMonths(months, now)
  const rows = Object.fromEntries(
    keys.map((k) => [k, { month: k, earned: 0, completed: 0, noShows: 0, cancelled: 0, booked: 0, upcoming: 0, byType: { video: 0, voice: 0, chat: 0 } }]),
  )
  let upcomingFees = 0
  let upcomingCount = 0
  for (const a of appointments) {
    const row = rows[monthKey(a.start)]
    if (a.status === 'booked' && !ended(a, now)) {
      upcomingFees += a.fee
      upcomingCount++
      if (row) {
        row.booked += a.fee
        row.upcoming++
      }
      continue
    }
    if (!row) continue
    if (a.status === 'completed') {
      row.earned += a.fee
      row.completed++
      row.byType[a.type] = (row.byType[a.type] ?? 0) + a.fee
    } else if (a.status === 'no_show') row.noShows++
    else if (a.status === 'cancelled') row.cancelled++
  }
  const list = keys.map((k) => rows[k])
  const total = list.reduce((s, r) => ({ earned: s.earned + r.earned, completed: s.completed + r.completed, noShows: s.noShows + r.noShows }), {
    earned: 0,
    completed: 0,
    noShows: 0,
  })
  return { months: list, total, upcoming: { fees: upcomingFees, count: upcomingCount }, thisMonth: list.at(-1) }
}

/** Spreadsheet-friendly download. */
export function earningsCsv(report, labels) {
  const head = [labels.month, labels.completed, labels.earned, labels.noShows, labels.cancelled, labels.upcoming, labels.booked]
  const lines = report.months.map((r) => [r.month, r.completed, r.earned, r.noShows, r.cancelled, r.upcoming, r.booked].join(','))
  return [head.join(','), ...lines].join('\r\n')
}
