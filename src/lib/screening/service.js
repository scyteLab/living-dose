/**
 * Mobile clinics and screenings (owner's document, section 9).
 *  Live: server functions from migration 0027 and netlify/functions/screening-walkin.mjs.
 *  Demo: everything in this browser, using the same rules (src/lib/screening/results.js).
 */
import { ORGS_BY_ID } from '@/data/organisations'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { loadMembership } from '@/lib/org/membership'
import { flagsFor, lagosToday, URGENT } from './results'

const remote = isSupabaseConfigured
const EVENTS = 'ld.screening.events'
const REQUESTS = 'ld.screening.requests'
export const TESTS = ['bp', 'sugar', 'bmi', 'eyes', 'dental']

const read = (key, fallback) => {
  try {
    return JSON.parse(window.localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, v) => window.localStorage.setItem(key, JSON.stringify(v))
const demoEvents = () => read(EVENTS, [])
const saveEvents = (list) => write(EVENTS, list)
const fail = (kind) => Object.assign(new Error(kind), { kind })

const publicEvent = (e, userId) => ({
  id: e.id,
  title: e.title,
  place: e.place,
  area: e.area,
  date: e.date,
  starts: e.starts,
  ends: e.ends,
  capacity: e.capacity,
  status: e.status,
  sponsor: ORGS_BY_ID[e.orgId]?.name ?? null,
  private: e.private,
  registered: e.registrations.length,
  mine: e.registrations.some((r) => r.userId === userId),
})

function visibleTo(e, userId) {
  if (e.status === 'cancelled') return false
  if (!e.private) return true
  return loadMembership(userId)?.orgId === e.orgId
}

// ---------------------------------------------------------------- members
export async function openEvents(userId) {
  if (remote) return unwrap(await supabase.rpc('screening_events_open'))
  const today = lagosToday()
  return demoEvents()
    .filter((e) => e.date >= today && visibleTo(e, userId))
    .sort((a, b) => (a.date + a.starts).localeCompare(b.date + b.starts))
    .map((e) => publicEvent(e, userId))
}

export async function register(userId, eventId, profile = {}) {
  if (remote) return unwrap(await supabase.rpc('register_screening', { p_event: eventId }))
  const list = demoEvents()
  const e = list.find((x) => x.id === eventId)
  if (!e || e.status !== 'open' || e.date < lagosToday()) throw fail('not-open')
  if (!visibleTo(e, userId)) throw fail('not-allowed')
  if (e.registrations.some((r) => r.userId === userId)) return
  if (e.capacity && e.registrations.length >= e.capacity) throw fail('event-full')
  e.registrations.push({
    userId,
    name: profile.name ?? '',
    email: profile.email ?? '',
    walkIn: false,
    registeredAt: new Date().toISOString(),
    referral: 'none',
    flags: [],
  })
  saveEvents(list)
}

export async function cancel(userId, eventId) {
  if (remote) return unwrap(await supabase.rpc('cancel_screening', { p_event: eventId }))
  const list = demoEvents()
  for (const e of list) if (e.id === eventId) e.registrations = e.registrations.filter((r) => r.userId !== userId || r.results)
  saveEvents(list)
}

export async function myScreenings(userId) {
  if (remote) return unwrap(await supabase.rpc('my_screenings'))
  return demoEvents()
    .flatMap((e) =>
      e.registrations
        .filter((r) => r.userId === userId)
        .map((r) => ({
          eventId: e.id,
          title: e.title,
          place: e.place,
          date: e.date,
          starts: e.starts,
          ends: e.ends,
          status: e.status,
          attended: Boolean(r.attended),
          results: r.results ?? null,
          flags: r.flags ?? [],
          referral: r.referral ?? 'none',
          referralNote: r.referralNote ?? null,
          recordedAt: r.recordedAt ?? null,
        })),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
}

// ---------------------------------------------------------------- clinic staff
export async function staffEvents() {
  if (remote) return unwrap(await supabase.rpc('staff_screening_events'))
  return demoEvents()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => ({ ...publicEvent(e), orgId: e.orgId ?? null, screened: e.registrations.filter((r) => r.results).length }))
}

/** Check a clinic day. Returns an error key or null. */
export function checkEvent(v, today = lagosToday()) {
  if (!v.title || v.title.trim().length < 3 || v.title.trim().length > 100) return 'title'
  if (!v.place || v.place.trim().length < 3) return 'place'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date ?? '') || (!v.id && v.date < today)) return 'date'
  if (!/^\d{2}:\d{2}$/.test(v.starts ?? '') || !/^\d{2}:\d{2}$/.test(v.ends ?? '') || v.ends <= v.starts) return 'time'
  if (v.capacity !== '' && v.capacity != null && !(Number(v.capacity) >= 1 && Number(v.capacity) <= 5000)) return 'capacity'
  return null
}

export async function saveEvent(v) {
  const capacity = v.capacity === '' || v.capacity == null ? null : Number(v.capacity)
  const orgId = v.orgId || null
  if (remote) {
    return unwrap(
      await supabase.rpc('staff_save_screening_event', {
        p_id: v.id ?? null,
        p_title: v.title,
        p_place: v.place,
        p_area: v.area ?? '',
        p_date: v.date,
        p_starts: v.starts,
        p_ends: v.ends,
        p_capacity: capacity,
        p_org_id: orgId,
        p_private: Boolean(v.private) && Boolean(orgId),
        p_status: v.status ?? 'open',
      }),
    )
  }
  const list = demoEvents()
  const data = {
    title: v.title.trim(),
    place: v.place.trim(),
    area: (v.area ?? '').trim(),
    date: v.date,
    starts: v.starts,
    ends: v.ends,
    capacity,
    orgId,
    private: Boolean(v.private) && Boolean(orgId),
    status: v.status ?? 'open',
  }
  if (v.id) {
    saveEvents(list.map((e) => (e.id === v.id ? { ...e, ...data } : e)))
    return v.id
  }
  const id = `s-${Date.now().toString(36)}`
  saveEvents([...list, { id, ...data, registrations: [] }])
  return id
}

export async function roster(eventId) {
  if (remote) return unwrap(await supabase.rpc('staff_screening_roster', { p_event: eventId }))
  const e = demoEvents().find((x) => x.id === eventId)
  return (e?.registrations ?? []).map((r) => ({ ...r, attended: Boolean(r.attended) }))
}

/** Save someone's results. Returns the flags the server worked out. */
export async function recordResult(eventId, userId, values, referral, note) {
  if (remote)
    return unwrap(
      await supabase.rpc('staff_record_screening', { p_event: eventId, p_user: userId, p_results: values, p_referral: referral, p_note: note ?? '' }),
    ).flags
  const list = demoEvents()
  const e = list.find((x) => x.id === eventId)
  const r = e?.registrations.find((x) => x.userId === userId)
  if (!r) throw fail('not-found')
  const flags = flagsFor(values)
  const first = !r.results
  Object.assign(r, {
    results: values,
    flags,
    referral: flags.some((f) => URGENT.includes(f)) ? 'urgent' : referral,
    referralNote: note?.trim() || null,
    attended: true,
    recordedAt: new Date().toISOString(),
  })
  saveEvents(list)
  if (first) {
    const key = `ld.inbox.${userId}`
    const inbox = read(key, [])
    const urgent = flags.some((f) => URGENT.includes(f))
    write(key, [
      {
        id: `scr-${eventId}`,
        kind: 'screening',
        title: urgent ? 'Your screening results need attention today' : 'Your screening results are ready',
        body: `Your results from ${e.title} are in your Living Dose account, with what they mean and what to do next.`,
        url: '/health/screenings',
        createdAt: new Date().toISOString(),
        readAt: null,
      },
      ...inbox,
    ])
  }
  return flags
}

/** Register a walk-in. Live: creates their account if needed and emails them. Returns { created, emailed }. */
export async function walkIn(eventId, email, firstName) {
  if (remote) {
    const { data } = await supabase.auth.getSession()
    let res
    try {
      res = await fetch('/.netlify/functions/screening-walkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.session?.access_token ?? ''}` },
        body: JSON.stringify({ eventId, email, firstName }),
      })
    } catch {
      throw fail('offline')
    }
    const body = await res.json().catch(() => null)
    if (res.status === 404 && !body) throw fail('not-configured')
    if (!res.ok || body?.error) throw fail(body?.error ?? 'failed')
    return body
  }
  const list = demoEvents()
  const e = list.find((x) => x.id === eventId)
  const clean = email.trim().toLowerCase()
  const userId = `walkin-${clean}`
  if (!e.registrations.some((r) => r.userId === userId)) {
    e.registrations.push({ userId, name: firstName.trim(), email: clean, walkIn: true, registeredAt: new Date().toISOString(), referral: 'none', flags: [] })
    saveEvents(list)
  }
  return { created: true, emailed: false }
}

// ---------------------------------------------------------------- organisations
export function checkRequest(v, today = lagosToday()) {
  const soonest = new Date(new Date(`${today}T12:00:00Z`).getTime() + 7 * 86_400_000).toISOString().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date ?? '') || v.date < soonest) return 'date'
  if (!v.place || v.place.trim().length < 3) return 'place'
  if (!(Number(v.headcount) >= 5 && Number(v.headcount) <= 5000)) return 'headcount'
  if (!v.tests?.length) return 'tests'
  return null
}

export async function requestScreening(org, v) {
  if (remote) {
    return unwrap(
      await supabase.rpc('org_request_screening', {
        p_date: v.date,
        p_place: v.place.trim(),
        p_headcount: Number(v.headcount),
        p_tests: v.tests,
        p_notes: v.notes ?? '',
      }),
    )
  }
  const list = read(REQUESTS, [])
  write(REQUESTS, [
    {
      id: `r-${Date.now().toString(36)}`,
      orgId: org.id,
      date: v.date,
      place: v.place.trim(),
      headcount: Number(v.headcount),
      tests: v.tests,
      notes: v.notes ?? '',
      status: 'new',
      eventId: null,
      createdAt: new Date().toISOString(),
    },
    ...list,
  ])
}

const hide = (n, screened) => (screened < 10 || (n > 0 && n < 5) ? null : n)

export async function orgScreenings(org) {
  if (remote) return unwrap(await supabase.rpc('org_screenings'))
  const events = demoEvents()
    .filter((e) => e.orgId === org.id)
    .map((e) => {
      const done = e.registrations.filter((r) => r.results)
      const count = (fn) => done.filter(fn).length
      const s = done.length
      return {
        id: e.id,
        title: e.title,
        place: e.place,
        date: e.date,
        starts: e.starts,
        ends: e.ends,
        status: e.status,
        registered: e.registrations.length,
        screened: s,
        raisedBp: hide(
          count((r) => r.flags.some((f) => f.startsWith('bp') && f !== 'bpLow')),
          s,
        ),
        raisedSugar: hide(
          count((r) => r.flags.some((f) => f.startsWith('sugar') && f !== 'sugarLow')),
          s,
        ),
        weight: hide(
          count((r) => r.flags.includes('bmiOver') || r.flags.includes('bmiObese')),
          s,
        ),
        referred: hide(
          count((r) => r.referral !== 'none'),
          s,
        ),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
  return { requests: read(REQUESTS, []).filter((r) => r.orgId === org.id), events }
}

export async function staffRequests() {
  if (remote) return unwrap(await supabase.rpc('staff_screening_requests'))
  return read(REQUESTS, []).map((r) => ({ ...r, orgName: ORGS_BY_ID[r.orgId]?.name ?? r.orgId }))
}

export async function updateRequest(id, status, eventId = null) {
  if (remote) return unwrap(await supabase.rpc('staff_update_screening_request', { p_id: id, p_status: status, p_event: eventId }))
  write(
    REQUESTS,
    read(REQUESTS, []).map((r) => (r.id === id ? { ...r, status, eventId } : r)),
  )
}
