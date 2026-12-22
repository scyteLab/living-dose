import { describe, expect, it } from 'vitest'
import { challengeState, checkChallenge, checkOrg, safe } from './wellness'

describe('corporate wellness', () => {
  const today = '2026-12-22'
  const base = { kind: 'checkin', title: 'Check in on 20 days', target: 20, startsOn: '2026-12-22', endsOn: '2027-01-20' }

  it('checks a new challenge', () => {
    expect(checkChallenge(base, today)).toBe(null)
    expect(checkChallenge({ ...base, title: 'x' }, today)).toBe('title')
    expect(checkChallenge({ ...base, endsOn: '2026-12-01', startsOn: '2026-11-01' }, today)).toBe('dates')
    expect(checkChallenge({ ...base, endsOn: '2026-12-20' }, today)).toBe('dates')
    expect(checkChallenge({ ...base, endsOn: '2027-06-01' }, today)).toBe('tooLong')
    expect(checkChallenge({ ...base, target: 40 }, today)).toBe('target')
    expect(checkChallenge({ ...base, kind: 'healthCheck', target: '' }, today)).toBe(null)
    expect(checkChallenge({ ...base, kind: 'steps' }, today)).toBe('kind')
  })

  it('knows whether a challenge is upcoming, running or ended', () => {
    expect(challengeState({ startsOn: '2026-12-23', endsOn: '2027-01-01' }, today)).toBe('upcoming')
    expect(challengeState({ startsOn: '2026-12-01', endsOn: '2026-12-22' }, today)).toBe('running')
    expect(challengeState({ startsOn: '2026-11-01', endsOn: '2026-12-21' }, today)).toBe('ended')
  })

  it('hides counts from 1 to 4, like the server', () => {
    expect([0, 1, 4, 5, 12].map(safe)).toEqual([0, null, null, 5, 12])
  })

  it('checks an organisation', () => {
    expect(checkOrg({ name: 'Acme Plastics', sector: 'manufacturing', seats: '300' })).toBe(null)
    expect(checkOrg({ name: 'A', sector: 'manufacturing' })).toBe('name')
    expect(checkOrg({ name: 'Acme', sector: 'mining' })).toBe('sector')
    expect(checkOrg({ name: 'Acme', sector: 'other', seats: '2.5' })).toBe('seats')
    expect(checkOrg({ name: 'Acme', sector: 'other', seats: '' })).toBe(null)
  })
})
