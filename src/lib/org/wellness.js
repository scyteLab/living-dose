/**
 * Corporate wellness (owner's document, section 8): the organisation an admin looks after,
 * email invitations, and wellness challenges.
 *  Live: server functions from migration 0026 and netlify/functions/org-invite.mjs.
 *        Organisations only ever get totals; any count from 1 to 4 is hidden.
 *  Demo: everything in this browser, with the same rules.
 */
import { ORGS_BY_ID } from '@/data/organisations'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { loadCheckins } from '@/lib/checkin/checkins'
import { SMALL_CELL } from './aggregate'
import { loadMembership } from './membership'

const remote = isSupabaseConfigured
const CHALLENGES = 'ld.orgchallenges' // not "ld.org." so it isn't mistaken for a membership
const INVITES = 'ld.orginvites'
export const KINDS = ['checkin', 'healthCheck']
export const lagosToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(now)

const readJson = (key, fallback) => {
  try {
    return JSON.parse(window.localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const writeJson = (key, value) => window.localStorage.setItem(key, JSON.stringify(value))

/** Hide counts from 1 to 4 (null), as the server does. */
export const safe = (n) => (n > 0 && n < SMALL_CELL ? null : n)

// ---------------------------------------------------------------- the admin's organisation
export async function loadAdminOrg(user, demoOrg) {
  if (!remote) {
    if (!demoOrg) return null
    const enrolled = Object.keys(window.localStorage).filter((k) => k.startsWith('ld.org.') && readJson(k, {})?.orgId === demoOrg.id).length
    return { ...demoOrg, enrolled, invited: (readJson(INVITES, {})[demoOrg.id] ?? []).length }
  }
  if (user?.app_metadata?.role !== 'org_admin') return null
  const { data, error } = await supabase.rpc('org_admin_organisation')
  if (error) return null
  return data
}

// ---------------------------------------------------------------- invitations
/** Send invitations. Returns { sent, skipped, failed, invalid } or { error }. */
export async function sendInvites(org, text) {
  if (!remote) {
    const { parseEmails } = await import('../../../netlify/lib/orgInvite.mjs')
    const { valid, invalid } = parseEmails(text)
    if (!valid.length) return { error: 'no-emails', invalid }
    if (valid.length > 100) return { error: 'too-many' }
    const all = readJson(INVITES, {})
    const before = new Set(all[org.id] ?? [])
    const fresh = valid.filter((e) => !before.has(e))
    writeJson(INVITES, { ...all, [org.id]: [...before, ...fresh] })
    return { sent: fresh.length, skipped: valid.length - fresh.length, failed: 0, invalid }
  }
  const { data } = await supabase.auth.getSession()
  let res
  try {
    res = await fetch('/.netlify/functions/org-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.session?.access_token ?? ''}` },
      body: JSON.stringify({ emails: text }),
    })
  } catch {
    return { error: 'offline' }
  }
  const body = await res.json().catch(() => null)
  if (res.status === 404 || res.status === 503) return { error: 'not-configured' }
  return body ?? { error: 'failed' }
}

// ---------------------------------------------------------------- challenges
/** Check a new challenge. Returns an error key or null. */
export function checkChallenge({ kind, title, target, startsOn, endsOn }, today = lagosToday()) {
  if (!KINDS.includes(kind)) return 'kind'
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 80) return 'title'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn ?? '')) return 'dates'
  if (endsOn < startsOn || endsOn < today) return 'dates'
  const days = Math.round((new Date(endsOn) - new Date(startsOn)) / 86_400_000) + 1
  if (days > 93) return 'tooLong'
  if (kind === 'checkin' && !(Number(target) >= 1 && Number(target) <= Math.min(60, days))) return 'target'
  return null
}

/** Running, upcoming or ended. */
export function challengeState(c, today = lagosToday()) {
  if (today < c.startsOn) return 'upcoming'
  if (today > c.endsOn) return 'ended'
  return 'running'
}

/** How far a member is: check-in days in the period, or a health check taken in it. */
export function demoProgress(userId, c) {
  if (c.kind === 'checkin') return loadCheckins(userId).filter((x) => x.date >= c.startsOn && x.date <= c.endsOn).length
  const checks = readJson(`ld.hc.results.${userId}`, [])
  return (Array.isArray(checks) ? checks : []).filter((h) => {
    const d = (h.date ?? h.createdAt ?? '').slice(0, 10)
    return d >= c.startsOn && d <= c.endsOn
  }).length
}

export async function adminChallenges(org) {
  if (remote) return unwrap(await supabase.rpc('org_challenge_report'))
  const enrolled = Object.keys(window.localStorage).filter((k) => k.startsWith('ld.org.') && readJson(k, {})?.orgId === org.id).length
  return readJson(CHALLENGES, [])
    .filter((c) => c.orgId === org.id)
    .sort((a, b) => b.endsOn.localeCompare(a.endsOn))
    .map((c) => {
      const joined = c.participants.length
      const reached = c.participants.filter((u) => demoProgress(u, c) >= c.target).length
      return { ...c, enrolled, joined: safe(joined), reached: joined < SMALL_CELL ? null : safe(reached), smallGroup: joined > 0 && joined < SMALL_CELL }
    })
}

export async function createChallenge(org, input) {
  const target = input.kind === 'healthCheck' ? 1 : Number(input.target)
  if (remote) {
    unwrap(
      await supabase.rpc('org_create_challenge', {
        p_kind: input.kind,
        p_title: input.title.trim(),
        p_target: target,
        p_starts: input.startsOn,
        p_ends: input.endsOn,
      }),
    )
    return
  }
  const list = readJson(CHALLENGES, [])
  const c = {
    id: `c-${Date.now().toString(36)}`,
    orgId: org.id,
    kind: input.kind,
    title: input.title.trim(),
    target,
    startsOn: input.startsOn,
    endsOn: input.endsOn,
    participants: [],
  }
  writeJson(CHALLENGES, [...list, c])
}

export async function endChallenge(id, today = lagosToday()) {
  if (remote) {
    unwrap(await supabase.rpc('org_end_challenge', { p_id: id }))
    return
  }
  const yesterday = new Date(new Date(`${today}T12:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10)
  const list = readJson(CHALLENGES, [])
    .filter((c) => !(c.id === id && c.startsOn > today))
    .map((c) => (c.id === id && c.endsOn >= today ? { ...c, endsOn: c.startsOn > yesterday ? c.startsOn : yesterday } : c))
  writeJson(CHALLENGES, list)
}

// ---------------------------------------------------------------- members
/** The member's workplace challenges (running, upcoming or ended in the last week), with their own progress. */
export async function myChallenges(userId) {
  if (remote) return unwrap(await supabase.rpc('my_challenges'))
  const m = loadMembership(userId)
  if (!m) return []
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
  return readJson(CHALLENGES, [])
    .filter((c) => c.orgId === m.orgId && c.endsOn >= weekAgo)
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn))
    .map((c) => {
      const joined = c.participants.includes(userId)
      return {
        id: c.id,
        kind: c.kind,
        title: c.title,
        target: c.target,
        startsOn: c.startsOn,
        endsOn: c.endsOn,
        orgName: ORGS_BY_ID[c.orgId]?.name ?? '',
        joined,
        progress: joined ? demoProgress(userId, c) : 0,
      }
    })
}

export async function joinChallenge(userId, id) {
  if (remote) {
    unwrap(await supabase.rpc('join_challenge', { p_id: id }))
    return
  }
  writeJson(
    CHALLENGES,
    readJson(CHALLENGES, []).map((c) => (c.id === id && !c.participants.includes(userId) ? { ...c, participants: [...c.participants, userId] } : c)),
  )
}

export async function leaveChallenge(userId, id) {
  if (remote) {
    unwrap(await supabase.from('challenge_participants').delete().eq('challenge_id', id).eq('user_id', userId))
    return
  }
  writeJson(
    CHALLENGES,
    readJson(CHALLENGES, []).map((c) => (c.id === id ? { ...c, participants: c.participants.filter((u) => u !== userId) } : c)),
  )
}

// ---------------------------------------------------------------- staff: organisations
export const SECTORS = ['manufacturing', 'education', 'insurance', 'finance', 'health', 'technology', 'government', 'retail', 'other']

export function checkOrg({ name, sector, seats }) {
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) return 'name'
  if (!SECTORS.includes(sector)) return 'sector'
  if (seats !== '' && seats != null && !(Number.isInteger(Number(seats)) && Number(seats) >= 1 && Number(seats) <= 100000)) return 'seats'
  return null
}

const DEMO_ORGS = 'ld.staff.orgs.demo'
function demoOrgs() {
  const saved = readJson(DEMO_ORGS, null)
  if (saved) return saved
  const seed = Object.values(ORGS_BY_ID).map((o) => ({ ...o, active: true, admins: [] }))
  writeJson(DEMO_ORGS, seed)
  return seed
}

export async function staffOrganisations() {
  if (remote) return unwrap(await supabase.rpc('staff_organisations'))
  return demoOrgs().map((o) => ({
    ...o,
    enrolled: Object.keys(window.localStorage).filter((k) => k.startsWith('ld.org.') && readJson(k, {})?.orgId === o.id).length,
  }))
}

export async function saveOrganisation(input) {
  const seats = input.seats === '' || input.seats == null ? null : Number(input.seats)
  if (remote) {
    return unwrap(
      await supabase.rpc('staff_save_organisation', {
        p_id: input.id ?? null,
        p_name: input.name.trim(),
        p_sector: input.sector,
        p_seats: seats,
        p_active: input.active ?? true,
      }),
    )
  }
  const list = demoOrgs()
  if (input.id) {
    writeJson(
      DEMO_ORGS,
      list.map((o) => (o.id === input.id ? { ...o, name: input.name.trim(), sector: input.sector, seats, active: input.active ?? o.active } : o)),
    )
    return { id: input.id }
  }
  const id =
    input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'org'
  const code = `${input.name
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .padEnd(4, 'L')
    .slice(0, 4)}${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`
  writeJson(DEMO_ORGS, [...list, { id, name: input.name.trim(), sector: input.sector, seats, code, active: true, admins: [] }])
  return { id }
}

export async function newOrgCode(id) {
  if (remote) return unwrap(await supabase.rpc('staff_new_org_code', { p_id: id }))
  const list = demoOrgs()
  const org = list.find((o) => o.id === id)
  const code = `${org.name
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .padEnd(4, 'L')
    .slice(0, 4)}${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`
  writeJson(
    DEMO_ORGS,
    list.map((o) => (o.id === id ? { ...o, code } : o)),
  )
  return code
}

export async function setOrgAdmin(email, orgId) {
  if (remote) {
    unwrap(await supabase.rpc('staff_set_org_admin', { p_email: email.trim(), p_org_id: orgId }))
    return
  }
  const clean = email.trim().toLowerCase()
  writeJson(
    DEMO_ORGS,
    demoOrgs().map((o) => {
      const admins = (o.admins ?? []).filter((a) => a !== clean)
      return { ...o, admins: o.id === orgId ? [...admins, clean].sort() : admins }
    }),
  )
}
