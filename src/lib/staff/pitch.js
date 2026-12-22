/**
 * Staff → Pitch numbers: headline totals for investors and partners.
 * Live: one server function (staff_pitch_numbers, migration 0023) adds everything up,
 * returning totals only (no names or health details).
 * Demo: the same shape built from the demo orders and consultations in this browser.
 * No sample or made-up numbers anywhere: what it shows is what was recorded.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { staffAppointments, staffOrders } from './service'

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** The last 6 month keys, oldest first. */
export function lastMonths(now = new Date(), count = 6) {
  return Array.from({ length: count }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1)))
}

/** Build the numbers from plain lists of orders and consultations (used in demo mode). */
export function pitchFromLists({ orders = [], appts = [], now = new Date() }) {
  const live = orders.filter((o) => o.status !== 'cancelled')
  const delivered = orders.filter((o) => o.status === 'delivered')
  const perBuyer = new Map()
  for (const o of live) perBuyer.set(o.userId, (perBuyer.get(o.userId) ?? 0) + 1)
  const booked = appts.filter((a) => ['booked', 'completed'].includes(a.status))
  const completed = appts.filter((a) => a.status === 'completed')
  const inMonth = (iso, key) => Boolean(iso) && monthKey(new Date(iso)) === key
  return {
    asOf: now.toISOString(),
    members: null,
    shop: {
      orders: live.length,
      delivered: delivered.length,
      sales: delivered.reduce((s, o) => s + (o.total ?? 0), 0),
      buyers: perBuyer.size,
      repeatBuyers: [...perBuyer.values()].filter((n) => n >= 2).length,
      paidOnline: orders.filter((o) => o.payment === 'paystack' && o.paymentStatus === 'paid').length,
    },
    care: {
      booked: booked.length,
      completed: completed.length,
      fees: completed.reduce((s, a) => s + (a.fee ?? 0), 0),
      professionals: null,
    },
    engagement: null,
    months: lastMonths(now).map((month) => ({
      month,
      members: null,
      orders: live.filter((o) => inMonth(o.createdAt, month)).length,
      sales: delivered.filter((o) => inMonth(o.createdAt, month)).reduce((s, o) => s + (o.total ?? 0), 0),
      consultations: booked.filter((a) => inMonth(a.start, month)).length,
    })),
    goals: [],
  }
}

export async function loadPitch() {
  if (!isSupabaseConfigured) {
    const [orders, appts] = await Promise.all([staffOrders(), staffAppointments()])
    return pitchFromLists({ orders, appts })
  }
  return unwrap(await supabase.rpc('staff_pitch_numbers'))
}

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : null)

/** Rates worth quoting, worked out from the totals (null when there's nothing to divide by). */
export function derive(p) {
  return {
    averageOrder: p.shop.delivered > 0 ? Math.round(p.shop.sales / p.shop.delivered) : null,
    repeatRate: pct(p.shop.repeatBuyers, p.shop.buyers),
    activeRate: p.members ? pct(p.members.active30, p.members.total) : null,
    onboardedRate: p.members ? pct(p.members.onboarded, p.members.total) : null,
    completionRate: pct(p.care.completed, p.care.booked),
  }
}

/** Plain text to paste into a deck, email or WhatsApp. `fmt` formats naira amounts. */
export function pitchText(p, fmt, date) {
  const d = derive(p)
  const lines = [`Living Dose: key numbers (${date})`, '']
  if (p.members) {
    lines.push(
      `Members: ${p.members.total} signed up, ${p.members.new30} new in the last 30 days, ${p.members.active30} active in the last 30 days${d.activeRate !== null ? ` (${d.activeRate}%)` : ''}.`,
    )
    if (p.members.families) lines.push(`Family links: ${p.members.families}.`)
  }
  lines.push(
    `Shop: ${p.shop.orders} orders, ${p.shop.delivered} delivered, ${fmt(p.shop.sales)} in delivered sales${d.averageOrder !== null ? `, average order ${fmt(d.averageOrder)}` : ''}.`,
  )
  if (d.repeatRate !== null) lines.push(`Repeat buyers: ${p.shop.repeatBuyers} of ${p.shop.buyers} (${d.repeatRate}%).`)
  lines.push(
    `Care: ${p.care.booked} consultations booked, ${p.care.completed} completed${p.care.professionals !== null ? `, ${p.care.professionals} professionals on the platform` : ''}.`,
  )
  if (p.engagement) {
    lines.push(
      `Engagement: ${p.engagement.healthChecks} health checks, ${p.engagement.checkins} daily check-ins (${p.engagement.checkins30} in the last 30 days), ${p.engagement.communityPosts} community posts.`,
    )
  }
  return lines.join('\n')
}
