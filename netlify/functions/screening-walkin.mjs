/**
 * POST /.netlify/functions/screening-walkin   { eventId, email, firstName }
 * For clinic staff (super admin, health admin, support admin): registers someone at a
 * clinic day. If they have no Living Dose account yet, one is created for their email and
 * they're emailed how to sign in and see their results.
 * Needs SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_URL; RESEND_API_KEY for the welcome email.
 */
import { createClient } from '@supabase/supabase-js'
import { checkWalkIn, CLINIC_ROLES, welcomeEmail } from '../lib/walkin.mjs'
import { sendEmail } from './notify-updates.mjs'

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export async function runWalkIn(db, input, { send = sendEmail, site = 'https://livingdose.com.ng' } = {}) {
  const bad = checkWalkIn(input)
  if (bad) return { error: bad, status: 400 }
  const email = input.email.trim().toLowerCase()
  const firstName = input.firstName.trim()
  const { data: event } = await db.from('screening_events').select('id, title, status').eq('id', input.eventId).maybeSingle()
  if (!event || event.status === 'cancelled') return { error: 'event', status: 404 }

  let { data: userId } = await db.rpc('service_user_id_by_email', { p_email: email })
  let created = false
  if (!userId) {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { first_name: firstName, walkIn: true } })
    if (error || !data?.user) return { error: 'failed', status: 502 }
    userId = data.user.id
    created = true
  }
  const { error } = await db
    .from('screening_registrations')
    .upsert({ event_id: event.id, user_id: userId, walk_in: true }, { onConflict: 'event_id,user_id', ignoreDuplicates: true })
  if (error) return { error: 'failed', status: 500 }
  let emailed = false
  if (created) emailed = await send(email, welcomeEmail({ firstName, email, eventTitle: event.title }, site))
  return { userId, created, emailed }
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return json({ error: 'not-configured' }, 503)
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'not-signed-in' }, 401)
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth } = await db.auth.getUser(token)
  if (!CLINIC_ROLES.includes(auth?.user?.app_metadata?.role)) return json({ error: 'not-allowed' }, 403)
  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad-request' }, 400)
  }
  const result = await runWalkIn(db, body ?? {}, { site: process.env.SITE_URL || 'https://livingdose.com.ng' })
  if (!result.error) {
    await db
      .from('staff_activity')
      .insert({ staff_id: auth.user.id, action: 'screening.walkin', detail: `${result.created ? 'new account' : 'existing account'} registered` })
  }
  return json(result, result.status ?? 200)
}
