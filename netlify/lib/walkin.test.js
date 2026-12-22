import { describe, expect, it } from 'vitest'
import { checkWalkIn, welcomeEmail } from './walkin.mjs'
import { runWalkIn } from '../functions/screening-walkin.mjs'

const eventId = '8a41c4a5-5f29-4042-8c4c-62876772f4b3'

function fakeDb({ existing = null } = {}) {
  const calls = []
  return {
    calls,
    rpc: async () => ({ data: existing }),
    auth: { admin: { createUser: async (o) => (calls.push(['create', o.email]), { data: { user: { id: 'new-user' } } }) } },
    from: (table) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: eventId, title: 'Imeko clinic day', status: 'open' } }) }) }),
      upsert: async (v) => (calls.push(['register', table, v.user_id, v.walk_in]), { error: null }),
    }),
  }
}

describe('clinic walk-ins', () => {
  it('checks the form', () => {
    expect(checkWalkIn({ eventId, email: 'ada@example.com', firstName: 'Ada' })).toBe(null)
    expect(checkWalkIn({ eventId: 'x', email: 'ada@example.com', firstName: 'Ada' })).toBe('event')
    expect(checkWalkIn({ eventId, email: 'ada', firstName: 'Ada' })).toBe('email')
    expect(checkWalkIn({ eventId, email: 'ada@example.com', firstName: ' ' })).toBe('name')
  })

  it('creates an account for someone new, registers them and emails them', async () => {
    const db = fakeDb()
    const sent = []
    const r = await runWalkIn(db, { eventId, email: ' Ada@Example.com ', firstName: 'Ada' }, { send: async (to, m) => (sent.push([to, m.subject]), true) })
    expect(r).toEqual({ userId: 'new-user', created: true, emailed: true })
    expect(db.calls).toEqual([
      ['create', 'ada@example.com'],
      ['register', 'screening_registrations', 'new-user', true],
    ])
    expect(sent).toEqual([['ada@example.com', 'Your Living Dose health profile is ready']])
  })

  it('uses an existing account and sends no email', async () => {
    const db = fakeDb({ existing: 'old-user' })
    const r = await runWalkIn(db, { eventId, email: 'bola@example.com', firstName: 'Bola' }, { send: async () => true })
    expect(r).toEqual({ userId: 'old-user', created: false, emailed: false })
    expect(db.calls).toEqual([['register', 'screening_registrations', 'old-user', true]])
  })

  it('writes a safe welcome email', () => {
    const e = welcomeEmail({ firstName: '<Ada>', email: 'ada@example.com', eventTitle: 'Imeko clinic day' })
    expect(e.html).toContain('&lt;Ada&gt;')
    expect(e.text).toContain('sign in with this email address (ada@example.com)')
  })
})
