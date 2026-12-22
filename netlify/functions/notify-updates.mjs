/**
 * Runs every 10 minutes (Netlify scheduled function). Finds new order updates,
 * consultation reminders and follow-ups, and sends each one once:
 *   in-app inbox (always) · phone notification · email, as each member chose.
 *
 * Netlify environment variables (the first two are already set for phone notifications):
 *   SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL
 *   RESEND_API_KEY   from resend.com → API Keys (secret). Without it, no emails; the rest still works.
 *   EMAIL_FROM       optional; defaults to "Living Dose <updates@livingdose.com.ng>"
 *   SITE_URL         optional; defaults to https://livingdose.com.ng
 * Phone notifications also need the VAPID keys (see netlify/lib/pushServer.mjs).
 */
import { createClient } from '@supabase/supabase-js'
import { appointmentEvents, emailFor, followUpEvents, messageFor, orderEvents, routeFor } from '../lib/notify.mjs'
import { lagosNow } from '../lib/push.mjs'
import { pushConfigured, sendToUsers } from '../lib/pushServer.mjs'

export const config = { schedule: '*/10 * * * *' }

const HOUR = 3_600_000

export async function sendEmail(to, mail, env = process.env) {
  if (!env.RESEND_API_KEY || !to) return false
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM || 'Living Dose <updates@livingdose.com.ng>',
      to: [to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
  }).catch(() => null)
  if (!res?.ok) console.error('notify: email failed', res?.status, res ? (await res.text().catch(() => '')).slice(0, 200) : 'network')
  return Boolean(res?.ok)
}

/**
 * One run. `send` lets tests replace the outside world:
 *   push(db, userIds, message) → devices reached
 *   email(address, mail) → true/false
 *   emailOf(db, userId) → address or null
 */
export async function runNotify(db, now = new Date(), send = {}) {
  const push = send.push ?? ((d, ids, m) => (pushConfigured() ? sendToUsers(d, ids, m) : 0))
  const email = send.email ?? sendEmail
  const emailOf = send.emailOf ?? (async (d, id) => (await d.auth.admin.getUserById(id)).data?.user?.email ?? null)
  const site = process.env.SITE_URL || 'https://livingdose.com.ng'

  const since = new Date(now.getTime() - 30 * 24 * HOUR).toISOString()
  const soon = new Date(now.getTime() + 25 * HOUR).toISOString()
  const [orders, upcoming, summaries] = await Promise.all([
    db.from('orders').select('id, user_id, status, total, history').gte('created_at', since),
    db.from('appointments').select('id, user_id, professional_id, type, starts_at, status').gte('starts_at', now.toISOString()).lte('starts_at', soon),
    db
      .from('consultation_summaries')
      .select('appointment_id, follow_up, written_at')
      .gte('written_at', new Date(now.getTime() - 110 * 24 * HOUR).toISOString()),
  ])
  for (const r of [orders, upcoming, summaries]) if (r.error) throw r.error

  // Appointments behind the follow-ups, plus any later ones (to see if they rebooked)
  const followIds = (summaries.data ?? []).filter((s) => s.follow_up).map((s) => s.appointment_id)
  let related = []
  if (followIds.length) {
    const first = await db.from('appointments').select('id, user_id, professional_id, type, starts_at, status').in('id', followIds)
    if (first.error) throw first.error
    const users = [...new Set((first.data ?? []).map((a) => a.user_id))]
    const later = users.length
      ? await db.from('appointments').select('id, user_id, professional_id, type, starts_at, status').in('user_id', users)
      : { data: [] }
    related = [...(first.data ?? []), ...(later.data ?? [])]
  }

  const events = [...orderEvents(orders.data ?? [], now), ...appointmentEvents(upcoming.data ?? [], now), ...followUpEvents(summaries.data ?? [], related, now)]
  if (!events.length) return { events: 0, inApp: 0, push: 0, email: 0 }

  // Skip what was already sent (push_log keeps one row per event)
  const userIds = [...new Set(events.map((e) => e.userId))]
  const [logged, prefs, profiles, pros] = await Promise.all([
    db.from('push_log').select('user_id, kind, ref').in('user_id', userIds).in('kind', ['order', 'appt-soon', 'appt-day', 'follow-up']),
    db.from('user_documents').select('user_id, data').eq('kind', 'notifications').in('user_id', userIds),
    db.from('profiles').select('id, first_name').in('id', userIds),
    db.from('professionals').select('id, name'),
  ])
  const done = new Set((logged.data ?? []).map((l) => `${l.user_id}|${l.kind}|${l.ref}`))
  const prefsBy = new Map((prefs.data ?? []).map((p) => [p.user_id, p.data]))
  const nameBy = new Map((profiles.data ?? []).map((p) => [p.id, p.first_name]))
  const proBy = new Map((pros.data ?? []).map((p) => [p.id, p.name]))

  const count = { events: 0, inApp: 0, push: 0, email: 0 }
  const { date } = lagosNow(now)
  for (const event of events) {
    if (done.has(`${event.userId}|${event.kind}|${event.ref}`)) continue
    // A day-before reminder is pointless once the hour-before one is due
    if (event.kind === 'appt-day' && events.some((e) => e.kind === 'appt-soon' && e.ref === event.ref)) continue
    const route = routeFor(event, prefsBy.get(event.userId), now)
    if (!route) continue // quiet hours: a later run sends it
    const message = messageFor(event, { firstName: nameBy.get(event.userId), proName: proBy.get(event.data.professionalId) })

    // Mark it sent first, so two overlapping runs can't both send it
    const { error: logError } = await db.from('push_log').insert({ user_id: event.userId, kind: event.kind, ref: event.ref, day: date })
    if (logError) continue
    count.events += 1

    const { error: inAppError } = await db
      .from('notifications')
      .insert({ user_id: event.userId, kind: event.kind, title: message.title, body: message.body, url: message.url })
    if (!inAppError) count.inApp += 1
    if (route.push) count.push += (await push(db, [event.userId], message)) > 0 ? 1 : 0
    if (route.email) {
      const address = await emailOf(db, event.userId)
      if (address && (await email(address, emailFor(message, site)))) count.email += 1
    }
  }

  // Tidy the inbox: drop notifications older than 90 days
  await db
    .from('notifications')
    .delete()
    .lt('created_at', new Date(now.getTime() - 90 * 24 * HOUR).toISOString())
  return count
}

export default async () => {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return new Response('not configured', { status: 200 })
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await runNotify(db)
    console.log('notify-updates:', JSON.stringify(result))
    return new Response(JSON.stringify(result), { status: 200 })
  } catch (err) {
    console.error('notify-updates:', err?.message ?? err)
    return new Response('failed', { status: 500 })
  }
}
