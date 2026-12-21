import { describe, expect, it, vi } from 'vitest'
import { callConfigured, callWindow, checkAccess, ensureRoom, meetingToken, roomName, roomRequest, tokenRequest } from './call.mjs'

const appt = {
  id: 'LC-7KQ2MX',
  user_id: 'u1',
  professional_id: 'funmi-adeyemi',
  type: 'video',
  starts_at: '2027-01-05T10:00:00.000Z',
  minutes: 30,
  status: 'booked',
}
const member = { id: 'u1' }
const pro = { id: 'p-user', app_metadata: { role: 'professional', professional_id: 'funmi-adeyemi' } }
const at = (iso) => new Date(iso)

const reply = (status, data) => ({ ok: status < 300, status, json: async () => data })

describe('video and voice calls', () => {
  it('needs the Daily key and the Supabase keys', () => {
    expect(callConfigured({})).toBe(false)
    expect(callConfigured({ DAILY_API_KEY: 'k', SUPABASE_SERVICE_ROLE_KEY: 's', VITE_SUPABASE_URL: 'u' })).toBe(true)
  })

  it('names rooms safely and expires them 15 minutes after the end', () => {
    expect(roomName('LC-7KQ2MX')).toBe('ld-lc-7kq2mx')
    expect(new Date(callWindow(appt).exp * 1000).toISOString()).toBe('2027-01-05T10:45:00.000Z')
  })

  it('lets only the member and their professional in, and only while open', () => {
    expect(checkAccess(appt, member, at('2027-01-05T09:52:00Z'))).toEqual({ ok: true, role: 'member' })
    expect(checkAccess(appt, pro, at('2027-01-05T10:20:00Z'))).toEqual({ ok: true, role: 'professional' })
    expect(checkAccess(appt, { id: 'someone-else' }, at('2027-01-05T10:00:00Z')).error).toBe('not-found')
    expect(checkAccess(appt, { id: 'x', app_metadata: { role: 'professional', professional_id: 'chidi-okafor' } }, at('2027-01-05T10:00:00Z')).error).toBe(
      'not-found',
    )
    expect(checkAccess(appt, member, at('2027-01-05T09:40:00Z')).error).toBe('too-early')
    expect(checkAccess(appt, member, at('2027-01-05T10:50:00Z')).error).toBe('closed')
    expect(checkAccess({ ...appt, status: 'cancelled' }, member, at('2027-01-05T10:00:00Z')).error).toBe('closed')
    expect(checkAccess({ ...appt, type: 'chat' }, member, at('2027-01-05T10:00:00Z')).error).toBe('chat-only')
    expect(checkAccess(null, member).error).toBe('not-found')
  })

  it('makes private rooms; voice calls start with the camera off', () => {
    expect(roomRequest(appt)).toMatchObject({ name: 'ld-lc-7kq2mx', privacy: 'private', properties: { eject_at_room_exp: true, start_video_off: false } })
    expect(roomRequest({ ...appt, type: 'voice' }).properties.start_video_off).toBe(true)
    expect(tokenRequest(appt, 'professional', 'Funmi Adeyemi').properties).toMatchObject({
      room_name: 'ld-lc-7kq2mx',
      is_owner: true,
      user_name: 'Funmi Adeyemi',
    })
    expect(tokenRequest(appt, 'member', '').properties).toMatchObject({ is_owner: false, user_name: 'Member' })
  })

  it('reuses a room that exists, or makes it', async () => {
    const env = { DAILY_API_KEY: 'k' }
    const found = vi.fn(async () => reply(200, { url: 'https://ld.daily.co/ld-lc-7kq2mx' }))
    expect((await ensureRoom(appt, { env, fetchImpl: found })).url).toContain('ld-lc-7kq2mx')
    expect(found).toHaveBeenCalledTimes(1)

    const calls = []
    const create = vi.fn(async (url, init) => {
      calls.push([init.method, url])
      return init.method === 'POST' ? reply(200, { url: 'https://ld.daily.co/ld-lc-7kq2mx' }) : reply(404, { error: 'not-found' })
    })
    await ensureRoom(appt, { env, fetchImpl: create })
    expect(calls).toEqual([
      ['GET', 'https://api.daily.co/v1/rooms/ld-lc-7kq2mx'],
      ['POST', 'https://api.daily.co/v1/rooms'],
    ])
  })

  it('asks Daily for a meeting token with the API key', async () => {
    const fetchImpl = vi.fn(async (url, init) => {
      expect(init.headers.authorization).toBe('Bearer k')
      return reply(200, { token: 'tok' })
    })
    expect(await meetingToken(appt, 'member', 'Ada', { env: { DAILY_API_KEY: 'k' }, fetchImpl })).toBe('tok')
    await expect(meetingToken(appt, 'member', 'Ada', { env: { DAILY_API_KEY: 'k' }, fetchImpl: async () => reply(401, {}) })).rejects.toThrow('daily-token-401')
  })
})
