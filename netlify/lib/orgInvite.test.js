import { describe, expect, it } from 'vitest'
import { inviteEmail, parseEmails } from './orgInvite.mjs'
import { runInvites } from '../functions/org-invite.mjs'

describe('organisation invitations', () => {
  it('reads emails pasted in any common way', () => {
    const { valid, invalid } = parseEmails('Ada@Acme.ng, bola@acme.ng; <chi@acme.ng>\nada@acme.ng  not-an-email')
    expect(valid).toEqual(['ada@acme.ng', 'bola@acme.ng', 'chi@acme.ng'])
    expect(invalid).toEqual(['not-an-email'])
  })

  it('writes an invitation with the code, the link and the privacy promise', () => {
    const e = inviteEmail({ name: 'Acme <Plastics>', code: 'ACME8301' })
    expect(e.subject).toBe('Acme <Plastics> invites you to Living Dose')
    expect(e.html).toContain('Acme &lt;Plastics&gt;')
    expect(e.html).toContain('https://livingdose.com.ng/account/organisation?code=ACME8301')
    expect(e.text).toMatch(/only ever sees anonymous totals/)
  })

  const fakeDb = (invites = []) => ({
    from: (table) => {
      let rows = table === 'organisations' ? [{ id: 'acme', name: 'Acme', code: 'ACME8301', active: true }] : [...invites]
      const q = {
        select: () => q,
        eq: (c, v) => ((rows = rows.filter((r) => r[c] === undefined || r[c] === v)), q),
        gte: (c, v) => ((rows = rows.filter((r) => r[c] >= v)), q),
        in: (c, vs) => ((rows = rows.filter((r) => vs.includes(r[c]))), q),
        maybeSingle: () => Promise.resolve({ data: rows[0] ?? null }),
        upsert: (v) => (invites.push(v), Promise.resolve({ error: null })),
        then: (resolve) => resolve({ data: rows, error: null }),
      }
      return q
    },
  })

  it('sends once per person per week, and records it', async () => {
    const now = new Date('2026-12-22T12:00:00Z')
    const invites = [{ org_id: 'acme', email: 'ada@acme.ng', sent_at: '2026-12-20T10:00:00Z' }]
    const sent = []
    const r = await runInvites(fakeDb(invites), 'acme', 'ada@acme.ng, bola@acme.ng, nope', { send: async (to) => (sent.push(to), true), now })
    expect(r).toEqual({ sent: 1, skipped: 1, failed: 0, invalid: ['nope'] })
    expect(sent).toEqual(['bola@acme.ng'])
    expect(invites.map((i) => i.email)).toContain('bola@acme.ng')
  })

  it('refuses empty and oversized lists', async () => {
    expect((await runInvites(fakeDb(), 'acme', 'nothing here')).error).toBe('no-emails')
    const many = Array.from({ length: 101 }, (_, i) => `p${i}@acme.ng`).join(',')
    expect((await runInvites(fakeDb(), 'acme', many)).error).toBe('too-many')
  })
})
