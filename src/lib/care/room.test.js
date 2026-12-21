import { describe, expect, it } from 'vitest'
import { cleanMessage, mergeMessage, roomState } from './room'

const appt = { id: 'LC-1', start: '2027-01-05T10:00:00.000Z', minutes: 30, status: 'booked' }
const at = (iso) => new Date(iso)

describe('consultation room', () => {
  it('opens 10 minutes before; calls close 15 and chat 30 minutes after the end', () => {
    expect(roomState(appt, at('2027-01-05T09:45:00Z'))).toMatchObject({ chat: 'early', call: 'early' })
    expect(roomState(appt, at('2027-01-05T09:51:00Z'))).toMatchObject({ chat: 'open', call: 'open' })
    expect(roomState(appt, at('2027-01-05T10:50:00Z'))).toMatchObject({ chat: 'open', call: 'closed' })
    expect(roomState(appt, at('2027-01-05T11:01:00Z'))).toMatchObject({ chat: 'closed', call: 'closed' })
    expect(roomState({ ...appt, status: 'cancelled' }, at('2027-01-05T10:00:00Z')).chat).toBe('closed')
  })

  it('tidies messages and keeps them within the limit', () => {
    expect(cleanMessage('  Hello doctor \n ')).toBe('Hello doctor')
    expect(cleanMessage('   ')).toBe('')
    expect(cleanMessage('x'.repeat(3000))).toHaveLength(2000)
    expect(cleanMessage(null)).toBe('')
  })

  it('adds each message once, in time order', () => {
    const a = { id: '1', at: '2027-01-05T10:00:01Z' }
    const b = { id: '2', at: '2027-01-05T10:00:00Z' }
    const list = mergeMessage(mergeMessage([], a), b)
    expect(list.map((m) => m.id)).toEqual(['2', '1'])
    expect(mergeMessage(list, a)).toBe(list)
  })
})
