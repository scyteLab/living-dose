/**
 * Video and voice consultations with Daily (daily.co).
 *
 * Each consultation gets its own private room, named after the booking. Nobody can
 * enter without a meeting token, and tokens are only handed out (by
 * netlify/functions/call.mjs) to the member and the professional of that booking,
 * from 10 minutes before the start until 15 minutes after the end. The room and the
 * tokens expire then too.
 *
 * Netlify environment variables:
 *   DAILY_API_KEY               Daily dashboard → Developers → API key (secret!)
 *   SUPABASE_SERVICE_ROLE_KEY   already set for notifications
 *   VITE_SUPABASE_URL           already set for the app
 */

export const OPENS_BEFORE_MIN = 10
export const CLOSES_AFTER_MIN = 15
const API = 'https://api.daily.co/v1'

export const callConfigured = (env = process.env) => Boolean(env.DAILY_API_KEY && env.SUPABASE_SERVICE_ROLE_KEY && env.VITE_SUPABASE_URL)

/** Room names: lower case letters, numbers and dashes. */
export const roomName = (appointmentId) =>
  `ld-${String(appointmentId)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')}`

/** When the call can be joined, in seconds since 1970 (Daily's format). */
export function callWindow(appt) {
  const start = new Date(appt.starts_at).getTime()
  const opens = start - OPENS_BEFORE_MIN * 60_000
  const closes = start + (appt.minutes + CLOSES_AFTER_MIN) * 60_000
  return { opens, closes, exp: Math.floor(closes / 1000) }
}

/**
 * Who may join, or why not.
 * @returns {{ ok: true, role: 'member'|'professional' } | { ok: false, error: string, status: number }}
 */
export function checkAccess(appt, user, now = new Date()) {
  if (!appt) return { ok: false, error: 'not-found', status: 404 }
  let role = null
  if (appt.user_id === user.id) role = 'member'
  else if (user.app_metadata?.role === 'professional' && user.app_metadata?.professional_id === appt.professional_id) role = 'professional'
  if (!role) return { ok: false, error: 'not-found', status: 404 }
  if (appt.type === 'chat') return { ok: false, error: 'chat-only', status: 400 }
  if (!['booked', 'completed'].includes(appt.status)) return { ok: false, error: 'closed', status: 409 }
  const { opens, closes } = callWindow(appt)
  const t = now.getTime()
  if (t < opens) return { ok: false, error: 'too-early', status: 409 }
  if (t > closes) return { ok: false, error: 'closed', status: 409 }
  return { ok: true, role }
}

export function roomRequest(appt) {
  return {
    name: roomName(appt.id),
    privacy: 'private',
    properties: {
      exp: callWindow(appt).exp,
      eject_at_room_exp: true,
      max_participants: 4,
      start_video_off: appt.type === 'voice',
      enable_prejoin_ui: true,
      enable_chat: false,
      enable_screenshare: appt.type === 'video',
      lang: 'en',
    },
  }
}

export function tokenRequest(appt, role, displayName) {
  return {
    properties: {
      room_name: roomName(appt.id),
      user_name: (displayName || (role === 'professional' ? 'Your expert' : 'Member')).slice(0, 60),
      exp: callWindow(appt).exp,
      eject_at_token_exp: true,
      is_owner: role === 'professional',
      start_video_off: appt.type === 'voice',
    },
  }
}

async function daily(path, { method = 'GET', body, env = process.env, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.DAILY_API_KEY}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

/** Get the consultation's room, making it the first time someone joins. */
export async function ensureRoom(appt, opts = {}) {
  const name = roomName(appt.id)
  const existing = await daily(`/rooms/${name}`, opts)
  if (existing.ok && existing.data?.url) return existing.data
  const made = await daily('/rooms', { ...opts, method: 'POST', body: roomRequest(appt) })
  if (made.ok && made.data?.url) return made.data
  // Two people joining at the same moment: the other one made it first
  const again = await daily(`/rooms/${name}`, opts)
  if (again.ok && again.data?.url) return again.data
  throw new Error(`daily-room-${made.status}`)
}

export async function meetingToken(appt, role, displayName, opts = {}) {
  const res = await daily('/meeting-tokens', { ...opts, method: 'POST', body: tokenRequest(appt, role, displayName) })
  if (!res.ok || !res.data?.token) throw new Error(`daily-token-${res.status}`)
  return res.data.token
}
