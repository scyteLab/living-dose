import { describe, expect, it } from 'vitest'
import { clientHistory, clientsFrom, earnings, earningsCsv, lastMonths, searchClients } from './clients'

const now = new Date('2027-01-20T12:00:00Z')
const a = (id, userId, start, extra = {}) => ({
  id,
  userId,
  professionalId: 'p1',
  type: 'video',
  start,
  minutes: 30,
  fee: 10000,
  status: 'completed',
  memberName: null,
  summary: null,
  shareResults: false,
  ...extra,
})

const list = [
  a('LC-1', 'u1', '2026-12-01T10:00:00Z', { memberName: 'Ada', summary: { writtenAt: '2026-12-01T11:00:00Z', followUp: '4weeks', nextSteps: [] } }),
  a('LC-2', 'u2', '2027-01-10T10:00:00Z', { memberName: 'Bola', type: 'chat', fee: 5000 }),
  a('LC-3', 'u2', '2027-01-25T10:00:00Z', { memberName: 'Bola', status: 'booked' }),
  a('LC-4', 'u3', '2027-01-15T10:00:00Z', { status: 'no_show' }),
  a('LC-5', 'u3', '2027-01-16T10:00:00Z', { status: 'cancelled' }),
]

describe('professional clients', () => {
  it('groups consultations by member, soonest next visit first', () => {
    const clients = clientsFrom(list, now)
    expect(clients.map((c) => c.userId)).toEqual(['u2', 'u3', 'u1'])
    const bola = clients[0]
    expect(bola).toMatchObject({ name: 'Bola', consultations: 2, completed: 1, summaryDue: true })
    expect(bola.next.id).toBe('LC-3')
    expect(clients.find((c) => c.userId === 'u3')).toMatchObject({ consultations: 1, summaryDue: false })
  })

  it('flags a follow-up that is due and not booked', () => {
    expect(clientsFrom(list, now).find((c) => c.userId === 'u1').followUpDue).toBe(true)
  })

  it('searches by name or booking reference', () => {
    const clients = clientsFrom(list, now)
    expect(searchClients(clients, 'bol').map((c) => c.userId)).toEqual(['u2'])
    expect(searchClients(clients, 'lc-1').map((c) => c.userId)).toEqual(['u1'])
    expect(searchClients(clients, ' ')).toHaveLength(3)
  })

  it("lists a client's consultations newest first", () => {
    expect(clientHistory(list, 'u2').map((x) => x.id)).toEqual(['LC-3', 'LC-2'])
  })

  it('counts earnings by month from completed consultations', () => {
    expect(lastMonths(3, now)).toEqual(['2026-11', '2026-12', '2027-01'])
    const r = earnings(list, now, 3)
    expect(r.thisMonth).toMatchObject({ month: '2027-01', earned: 5000, completed: 1, noShows: 1, cancelled: 1, booked: 10000, upcoming: 1 })
    expect(r.months[1]).toMatchObject({ month: '2026-12', earned: 10000, completed: 1 })
    expect(r.total).toEqual({ earned: 15000, completed: 2, noShows: 1 })
    expect(r.upcoming).toEqual({ fees: 10000, count: 1 })
    expect(r.thisMonth.byType).toMatchObject({ chat: 5000, video: 0 })
  })

  it('makes a CSV for spreadsheets', () => {
    const csv = earningsCsv(earnings(list, now, 2), {
      month: 'Month',
      completed: 'Completed',
      earned: 'Earned',
      noShows: 'No-shows',
      cancelled: 'Cancelled',
      upcoming: 'Upcoming',
      booked: 'Booked',
    })
    expect(csv.split('\r\n')).toEqual(['Month,Completed,Earned,No-shows,Cancelled,Upcoming,Booked', '2026-12,1,10000,0,0,0,0', '2027-01,1,5000,1,1,1,10000'])
  })
})
