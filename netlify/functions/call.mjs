/**
 * /.netlify/functions/call
 *   POST { appointmentId }  → { url, type }   a link to join the video or voice call
 * Needs the person's Supabase access token. Only the member and the professional of
 * the booking get a link, and only while the call is open. See netlify/lib/call.mjs.
 */
import { createClient } from '@supabase/supabase-js'
import { callConfigured, checkAccess, ensureRoom, meetingToken } from '../lib/call.mjs'

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  if (!callConfigured()) return json({ error: 'not-configured' }, 503)

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'not-signed-in' }, 401)
  const db = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error: authError } = await db.auth.getUser(token)
  if (authError || !auth?.user) return json({ error: 'not-signed-in' }, 401)

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad-request' }, 400)
  }
  const id = typeof body?.appointmentId === 'string' ? body.appointmentId.slice(0, 40) : ''
  if (!id) return json({ error: 'bad-request' }, 400)

  const { data: appt } = await db
    .from('appointments')
    .select('id, user_id, professional_id, type, starts_at, minutes, status, member_name, professionals(name)')
    .eq('id', id)
    .maybeSingle()

  const access = checkAccess(appt, auth.user)
  if (!access.ok) return json({ error: access.error }, access.status)

  const name = access.role === 'professional' ? appt.professionals?.name : appt.member_name || auth.user.user_metadata?.first_name
  try {
    const room = await ensureRoom(appt)
    const pass = await meetingToken(appt, access.role, name)
    return json({ url: `${room.url}?t=${encodeURIComponent(pass)}`, type: appt.type })
  } catch (err) {
    console.error('call', err.message)
    return json({ error: 'call-failed' }, 502)
  }
}
