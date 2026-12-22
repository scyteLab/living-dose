import { describe, expect, it } from 'vitest'
import { appointmentEvents, emailFor, followUpEvents, messageFor, orderEvents, routeFor } from './notify.mjs'
import { runNotify } from '../functions/notify-updates.mjs'

// 12:00 in Lagos (11:00 UTC): outside default quiet hours
const now = new Date('2026-12-22T11:00:00Z')
const ago = (h) => new Date(now.getTime() - h * 3_600_000).toISOString()
const ahead = (m) => new Date(now.getTime() + m * 60_000).toISOString()

describe('which events are due', () => {
  it('order updates: recent changes to packed, on the way, delivered or cancelled', () => {
    const orders = [
      {
        id: 'LD1',
        user_id: 'u',
        status: 'packed',
        total: 9000,
        history: [
          { status: 'placed', at: ago(5) },
          { status: 'packed', at: ago(1) },
        ],
      },
      { id: 'LD2', user_id: 'u', status: 'placed', history: [{ status: 'placed', at: ago(1) }] },
      { id: 'LD3', user_id: 'u', status: 'delivered', history: [{ status: 'delivered', at: ago(30) }] },
    ]
    expect(orderEvents(orders, now).map((e) => e.ref)).toEqual(['LD1:packed'])
  })

  it('consultation reminders: the day before, and within the hour', () => {
    const appts = [
      { id: 'a1', user_id: 'u', status: 'booked', starts_at: ahead(45) },
      { id: 'a2', user_id: 'u', status: 'booked', starts_at: ahead(20 * 60) },
      { id: 'a3', user_id: 'u', status: 'cancelled', starts_at: ahead(30) },
      { id: 'a4', user_id: 'u', status: 'booked', starts_at: ahead(90) },
    ]
    expect(appointmentEvents(appts, now).map((e) => `${e.kind}:${e.ref}`)).toEqual(['appt-soon:a1', 'appt-day:a2'])
  })

  it('follow-ups: near the date, and not if they already rebooked', () => {
    const appts = [
      { id: 'p1', user_id: 'u', professional_id: 'funmi', status: 'completed', starts_at: ago(24 * 13) },
      { id: 'p2', user_id: 'v', professional_id: 'chidi', status: 'completed', starts_at: ago(24 * 13) },
      { id: 'p3', user_id: 'v', professional_id: 'chidi', status: 'booked', starts_at: ahead(60 * 24 * 3) },
    ]
    const summaries = [
      { appointment_id: 'p1', follow_up: '2weeks', written_at: ago(24 * 13) },
      { appointment_id: 'p2', follow_up: '2weeks', written_at: ago(24 * 13) },
    ]
    expect(followUpEvents(summaries, appts, now).map((e) => e.ref)).toEqual(['p1'])
  })
})

describe('where each event goes', () => {
  const order = { kind: 'order', type: 'orders' }
  it('uses push and email as chosen, with email on by default', () => {
    expect(routeFor(order, null, now)).toEqual({ inApp: true, push: true, email: true })
    expect(routeFor(order, { channels: { push: false, email: false } }, now)).toEqual({ inApp: true, push: false, email: false })
  })

  it('order updates switched off still land in the inbox', () => {
    expect(routeFor(order, { orders: false }, now)).toEqual({ inApp: true, push: false, email: false })
  })

  it('waits for quiet hours to end, except consultation reminders; no email an hour before', () => {
    const night = new Date('2026-12-22T22:00:00Z') // 23:00 Lagos
    expect(routeFor(order, null, night)).toBe(null)
    expect(routeFor({ kind: 'appt-soon', type: 'consultations' }, null, night)).toEqual({ inApp: true, push: true, email: false })
  })
})

describe('the words', () => {
  it('writes clear messages with links into the app', () => {
    const m = messageFor({ kind: 'order', data: { id: 'LD1', status: 'delivered', total: 12500 } })
    expect(m).toMatchObject({ title: 'Your order was delivered', url: '/orders/LD1' })
    expect(m.body).toContain('₦12,500')
    const r = messageFor(
      { kind: 'appt-day', data: { id: 'a2', start: ahead(20 * 60), professionalId: 'funmi' } },
      { firstName: 'Ada', proName: 'Funmi Adeyemi' },
    )
    expect(r.body).toMatch(/^Ada, your consultation with Funmi Adeyemi is on /)
    expect(messageFor({ kind: 'follow-up', data: { id: 'p1', professionalId: 'funmi' } }).url).toBe('/care/funmi')
  })

  it('makes a safe email with a button', () => {
    const e = emailFor({ title: 'Hi <b>', body: 'Body & more', url: '/orders/LD1' })
    expect(e.subject).toBe('Hi <b>')
    expect(e.html).toContain('Hi &lt;b&gt;')
    expect(e.html).toContain('https://livingdose.com.ng/orders/LD1')
    expect(e.text).toContain('Body & more')
  })
})

function fakeDb(tables) {
  const writes = []
  const query = (table) => {
    let rows = [...(tables[table] ?? [])]
    const q = {
      select: () => q,
      eq: (c, v) => ((rows = rows.filter((r) => r[c] === v)), q),
      in: (c, vs) => ((rows = rows.filter((r) => vs.includes(r[c]))), q),
      gte: (c, v) => ((rows = rows.filter((r) => r[c] === undefined || r[c] >= v)), q),
      lte: (c, v) => ((rows = rows.filter((r) => r[c] === undefined || r[c] <= v)), q),
      lt: () => q,
      delete: () => (writes.push(['delete', table]), q),
      insert: (v) => {
        writes.push(['insert', table, v])
        if (table === 'push_log') tables.push_log = [...(tables.push_log ?? []), v]
        return Promise.resolve({ error: null })
      },
      then: (resolve) => resolve({ data: rows, error: null }),
    }
    return q
  }
  return { from: query, writes }
}

describe('a run', () => {
  const tables = () => ({
    orders: [{ id: 'LD1', user_id: 'u1', status: 'onTheWay', total: 9000, created_at: ago(5), history: [{ status: 'onTheWay', at: ago(0.2) }] }],
    appointments: [{ id: 'a1', user_id: 'u2', professional_id: 'funmi', type: 'video', status: 'booked', starts_at: ahead(30) }],
    consultation_summaries: [],
    user_documents: [{ user_id: 'u2', kind: 'notifications', data: { channels: { push: true, email: true } } }],
    profiles: [{ id: 'u1', first_name: 'Ada' }],
    professionals: [{ id: 'funmi', name: 'Funmi Adeyemi' }],
    push_log: [],
  })

  it('sends each event once: inbox, push and email as chosen', async () => {
    const t = tables()
    const db = fakeDb(t)
    const sent = { push: [], email: [] }
    const send = {
      push: async (_db, ids, m) => (sent.push.push([ids[0], m.title]), 1),
      email: async (to, mail) => (sent.email.push([to, mail.subject]), true),
      emailOf: async (_db, id) => `${id}@example.com`,
    }
    const first = await runNotify(db, now, send)
    expect(first).toEqual({ events: 2, inApp: 2, push: 2, email: 1 })
    expect(sent.email).toEqual([['u1@example.com', 'Your order is on the way']]) // no email an hour before a consultation
    expect(sent.push.map((p) => p[1])).toEqual(['Your order is on the way', 'Your consultation starts soon'])
    expect(db.writes.filter((w) => w[1] === 'notifications' && w[0] === 'insert')).toHaveLength(2)

    const again = await runNotify(fakeDb(t), now, send)
    expect(again.events).toBe(0)
  })
})
