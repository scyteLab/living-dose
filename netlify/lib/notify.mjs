/**
 * Notifications for orders, consultations and follow-ups (owner's document, section 3).
 * Pure functions (no network), tested in netlify/lib/notify.test.js.
 * netlify/functions/notify-updates.mjs runs them every 10 minutes and sends each event
 * to the in-app inbox (always), phone notifications and email, as the member chose.
 */
import { inQuietHours, lagosNow } from './push.mjs'

const HOUR = 3_600_000
const DAY = 24 * HOUR
export const FOLLOW_UP_DAYS = { '2weeks': 14, '4weeks': 28, '3months': 91 }
const ORDER_STATES = ['packed', 'onTheWay', 'delivered', 'cancelled']

export const DEFAULT_PREFS = { orders: true, channels: { push: true, email: true }, quietStart: '21:30', quietEnd: '07:00' }

/** Order status changes in the last day that the member should hear about. */
export function orderEvents(orders, now = new Date()) {
  const events = []
  for (const o of orders) {
    if (!ORDER_STATES.includes(o.status)) continue
    const last = [...(o.history ?? [])].reverse().find((h) => h.status === o.status)
    const at = last?.at ? new Date(last.at) : null
    if (!at || now - at > DAY || at > now) continue
    events.push({ userId: o.user_id, kind: 'order', ref: `${o.id}:${o.status}`, type: 'orders', data: { id: o.id, status: o.status, total: o.total } })
  }
  return events
}

/**
 * Consultation reminders: one the day before (between 2 and 24 hours ahead)
 * and one just before (within 70 minutes).
 */
export function appointmentEvents(appts, now = new Date()) {
  const events = []
  for (const a of appts) {
    if (a.status !== 'booked') continue
    const ahead = new Date(a.starts_at) - now
    const data = { id: a.id, start: a.starts_at, type: a.type, professionalId: a.professional_id }
    if (ahead > 0 && ahead <= 70 * 60_000) events.push({ userId: a.user_id, kind: 'appt-soon', ref: a.id, type: 'consultations', urgent: true, data })
    else if (ahead > 2 * HOUR && ahead <= DAY) events.push({ userId: a.user_id, kind: 'appt-day', ref: a.id, type: 'consultations', data })
  }
  return events
}

/**
 * Follow-up reminders: from 3 days before the date the professional set,
 * unless the member has already booked a later consultation with them.
 */
export function followUpEvents(summaries, appts, now = new Date()) {
  const byId = new Map(appts.map((a) => [a.id, a]))
  const events = []
  for (const s of summaries) {
    const days = FOLLOW_UP_DAYS[s.follow_up]
    const appt = byId.get(s.appointment_id)
    if (!days || !s.written_at || !appt) continue
    const due = new Date(new Date(s.written_at).getTime() + days * DAY)
    if (due - now > 3 * DAY || now - due > 14 * DAY) continue
    const rebooked = appts.some(
      (a) =>
        a.id !== appt.id &&
        a.user_id === appt.user_id &&
        a.professional_id === appt.professional_id &&
        a.status !== 'cancelled' &&
        new Date(a.starts_at) > new Date(appt.starts_at),
    )
    if (rebooked) continue
    events.push({
      userId: appt.user_id,
      kind: 'follow-up',
      ref: appt.id,
      type: 'consultations',
      data: { id: appt.id, professionalId: appt.professional_id, due: due.toISOString() },
    })
  }
  return events
}

/** The member's saved choices, filled in with defaults. */
export function prefsFrom(saved) {
  return {
    ...DEFAULT_PREFS,
    ...(saved ?? {}),
    channels: { ...DEFAULT_PREFS.channels, ...(saved?.channels ?? {}) },
  }
}

/**
 * Where an event goes now: { inApp, push, email }, or null to try again on a later run
 * (during quiet hours). Consultation reminders are always on and ignore quiet hours;
 * the member still picks push and email.
 */
export function routeFor(event, saved, now = new Date()) {
  const prefs = prefsFrom(saved)
  if (event.type === 'orders' && prefs.orders === false) return { inApp: true, push: false, email: false }
  const quiet = inQuietHours(lagosNow(now).minutes, prefs.quietStart, prefs.quietEnd)
  if (quiet && event.kind !== 'appt-soon' && event.kind !== 'appt-day') return null
  return {
    inApp: true,
    push: prefs.channels.push !== false,
    // a reminder an hour before is too late for email to help
    email: prefs.channels.email === true && event.kind !== 'appt-soon',
  }
}

const naira = (n) => `₦${Math.round(n ?? 0).toLocaleString('en-NG')}`
const lagosClock = (iso) => new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
const lagosTime = (iso) =>
  new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  )

const ORDER_TEXT = {
  packed: ['Your order is packed', 'Order {id} is packed and will leave for delivery soon.'],
  onTheWay: ['Your order is on the way', 'Order {id} is on its way. The rider will call before arriving.'],
  delivered: ['Your order was delivered', 'Order {id} ({total}) was delivered. Enjoy your food, and thank you for shopping with Living Dose.'],
  cancelled: [
    'Your order was cancelled',
    'Order {id} was cancelled. If you paid online, your refund is on its way. Reply or contact us if anything is unclear.',
  ],
}

/** The words for one event. `proName` is the professional's name, when there is one. */
export function messageFor(event, { firstName, proName } = {}) {
  const hi = firstName ? `${firstName}, ` : ''
  const d = event.data
  if (event.kind === 'order') {
    const [title, body] = ORDER_TEXT[d.status]
    return { title, body: body.replace('{id}', d.id).replace('{total}', naira(d.total)), url: `/orders/${d.id}`, tag: `order-${d.id}` }
  }
  const who = proName ?? 'your professional'
  if (event.kind === 'appt-soon')
    return {
      title: 'Your consultation starts soon',
      body: `${hi}your consultation with ${who} starts at ${lagosClock(d.start)}. Open the room a few minutes early.`,
      url: `/care/appointments/${d.id}/room`,
      tag: `appt-${d.id}`,
      urgent: true,
    }
  if (event.kind === 'appt-day')
    return {
      title: 'Consultation reminder',
      body: `${hi}your consultation with ${who} is on ${lagosTime(d.start)}. Need to change it? You can reschedule in the app.`,
      url: `/care/appointments/${d.id}`,
      tag: `appt-${d.id}`,
    }
  return {
    title: 'Time for your follow-up',
    body: `${hi}${who} asked to see you again around now. Book your follow-up so you keep your progress going.`,
    url: `/care/${d.professionalId}`,
    tag: `follow-${d.id}`,
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** A plain, branded email for a message. `site` is the app's address. */
export function emailFor(message, site = 'https://livingdose.com.ng') {
  const link = `${site}${message.url}`
  const html = `<!doctype html><html><body style="margin:0;background:#FAF8F3;font-family:Arial,Helvetica,sans-serif;color:#1E3318">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #E6E0D3">
<tr><td style="padding:22px 26px 0;font-weight:bold;font-size:18px;color:#7CAF42">LIVING <span style="color:#F57F17">DOSE</span></td></tr>
<tr><td style="padding:14px 26px 0;font-size:20px;font-weight:bold">${esc(message.title)}</td></tr>
<tr><td style="padding:10px 26px 0;font-size:15px;line-height:1.55">${esc(message.body)}</td></tr>
<tr><td style="padding:20px 26px 26px"><a href="${esc(link)}" style="display:inline-block;background:#7CAF42;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">Open Living Dose</a></td></tr>
</table>
<p style="max-width:520px;font-size:12px;color:#5f6f58;line-height:1.5;padding:14px 10px 0">You're getting this because you have email updates on. Change what we send in the app: Account → Notifications.</p>
</td></tr></table></body></html>`
  const text = `${message.title}\n\n${message.body}\n\nOpen Living Dose: ${link}\n\nChange what we send in the app: Account → Notifications.`
  return { subject: message.title, html, text }
}
