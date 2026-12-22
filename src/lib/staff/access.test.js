import { describe, expect, it } from 'vitest'
import { areaForPath, roleCan, ROLES } from './access'
import { checkMember, sortTeam } from './team'

describe('staff roles', () => {
  it('super admin can do everything, including the team page', () => {
    for (const area of ['orders', 'orders.update', 'catalogue', 'recipes', 'appointments', 'moderation', 'review', 'waitlist', 'activity', 'team']) {
      expect(roleCan('admin', area)).toBe(true)
    }
  })

  it('older staff accounts keep every area except the team page', () => {
    expect(roleCan('staff', 'catalogue')).toBe(true)
    expect(roleCan('staff', 'team')).toBe(false)
  })

  it('each role only gets its own areas', () => {
    expect(roleCan('marketplace', 'catalogue')).toBe(true)
    expect(roleCan('marketplace', 'recipes')).toBe(false)
    expect(roleCan('finance', 'orders')).toBe(true)
    expect(roleCan('finance', 'orders.update')).toBe(false)
    expect(roleCan('finance', 'pitch')).toBe(true)
    expect(roleCan('marketplace', 'pitch')).toBe(false)
    expect(roleCan('health', 'appointments')).toBe(true)
    expect(roleCan('health', 'orders')).toBe(false)
    expect(roleCan('nutrition', 'review')).toBe(true)
    expect(roleCan('content', 'moderation')).toBe(true)
    expect(roleCan('support', 'waitlist')).toBe(true)
    expect(roleCan('support', 'catalogue')).toBe(false)
  })

  it('everyone on the team sees the overview; nobody else sees anything', () => {
    for (const role of ROLES) expect(roleCan(role, 'overview')).toBe(true)
    expect(roleCan(null, 'overview')).toBe(false)
    expect(roleCan('member', 'orders')).toBe(false)
  })

  it('only the super admin sees the activity log and team', () => {
    for (const role of ROLES.filter((r) => r !== 'admin')) {
      expect(roleCan(role, 'activity')).toBe(false)
      expect(roleCan(role, 'team')).toBe(false)
    }
  })

  it('maps addresses to areas', () => {
    expect(areaForPath('/staff')).toBe('overview')
    expect(areaForPath('/staff/')).toBe('overview')
    expect(areaForPath('/staff/content')).toBe('review')
    expect(areaForPath('/staff/catalogue')).toBe('catalogue')
    expect(areaForPath('/staff/team')).toBe('team')
  })
})

describe('team', () => {
  it('checks the add form', () => {
    expect(checkMember({ email: 'ada@livingdose.com.ng', role: 'support' })).toBe(null)
    expect(checkMember({ email: 'ada', role: 'support' })).toBe('email')
    expect(checkMember({ email: 'ada@x.ng', role: 'god' })).toBe('role')
  })

  it('lists super admins first, then by role', () => {
    const list = sortTeam([
      { email: 'b@x.ng', role: 'support' },
      { email: 'a@x.ng', role: 'health' },
      { email: 'c@x.ng', role: 'admin' },
    ])
    expect(list.map((m) => m.role)).toEqual(['admin', 'health', 'support'])
  })
})
