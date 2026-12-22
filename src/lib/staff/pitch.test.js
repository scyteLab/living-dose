import { describe, expect, it } from 'vitest'
import { derive, lastMonths, pitchFromLists, pitchText } from './pitch'

const now = new Date(2026, 11, 22)
const orders = [
  { id: '1', userId: 'a', status: 'delivered', total: 10000, createdAt: '2026-12-02T10:00:00Z' },
  { id: '2', userId: 'a', status: 'placed', total: 5000, createdAt: '2026-12-10T10:00:00Z' },
  { id: '3', userId: 'b', status: 'cancelled', total: 9000, createdAt: '2026-11-10T10:00:00Z' },
  { id: '4', userId: 'b', status: 'delivered', total: 6000, createdAt: '2026-11-12T10:00:00Z', payment: 'paystack', paymentStatus: 'paid' },
]
const appts = [
  { status: 'completed', fee: 15000, start: '2026-12-05T09:00:00Z' },
  { status: 'booked', fee: 15000, start: '2026-12-28T09:00:00Z' },
  { status: 'cancelled', fee: 15000, start: '2026-12-01T09:00:00Z' },
]

describe('pitch numbers', () => {
  it('lists the last six months, oldest first', () => {
    expect(lastMonths(now)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
  })

  it('leaves out cancelled orders and counts sales from delivered orders only', () => {
    const p = pitchFromLists({ orders, appts, now })
    expect(p.shop).toEqual({ orders: 3, delivered: 2, sales: 16000, buyers: 2, repeatBuyers: 1, paidOnline: 1 })
    expect(p.care).toMatchObject({ booked: 2, completed: 1, fees: 15000 })
    const dec = p.months.at(-1)
    expect(dec).toMatchObject({ month: '2026-12', orders: 2, sales: 10000, consultations: 2 })
    expect(p.months.at(-2)).toMatchObject({ orders: 1, sales: 6000 })
  })

  it('works out rates, and leaves them empty when there is nothing to divide', () => {
    const d = derive(pitchFromLists({ orders, appts, now }))
    expect(d).toMatchObject({ averageOrder: 8000, repeatRate: 50, completionRate: 50, activeRate: null })
    const empty = derive(pitchFromLists({ now }))
    expect(empty.averageOrder).toBe(null)
    expect(empty.repeatRate).toBe(null)
  })

  it('writes a copyable summary', () => {
    const p = {
      ...pitchFromLists({ orders, appts, now }),
      members: { total: 120, onboarded: 100, new30: 30, active30: 60, families: 4 },
      engagement: { healthChecks: 80, checkins: 400, checkins30: 150, communityPosts: 25, organisations: 1 },
    }
    p.care.professionals = 6
    const text = pitchText(p, (n) => `₦${n}`, '22 Dec 2026')
    expect(text).toContain('Members: 120 signed up, 30 new in the last 30 days, 60 active in the last 30 days (50%).')
    expect(text).toContain('Shop: 3 orders, 2 delivered, ₦16000 in delivered sales, average order ₦8000.')
    expect(text).toContain('6 professionals on the platform')
    expect(text).toContain('400 daily check-ins (150 in the last 30 days)')
  })
})
