/**
 * Staff → Professionals (verify applications, pause or restore profiles) and
 * Staff → Users (find members, suspend or restore accounts). Migration 0028.
 * Demo mode works on this browser's data.
 */
import { PROFESSIONALS, PROFESSIONALS_BY_ID } from '@/data/professionals'
import { DEMO_PROS, fromRow, setDirectory } from '@/lib/pro/directory'
import { DEMO_APPS, writeDemoApps } from '@/lib/pro/apply'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { logAction } from './api'

const remote = isSupabaseConfigured
const read = (key, fallback) => {
  try {
    return JSON.parse(window.localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, v) => window.localStorage.setItem(key, JSON.stringify(v))
const fail = (kind) => Object.assign(new Error(kind), { kind })

const appFromRow = (r) => ({
  id: r.id,
  userId: r.user_id,
  email: r.email,
  status: r.status,
  name: r.name,
  title: r.title,
  specialty: r.specialty,
  years: r.years,
  languages: r.languages,
  focus: r.focus,
  types: r.types,
  fees: r.fees,
  schedule: r.schedule,
  bio: r.bio,
  education: r.education,
  registrationBody: r.registration_body,
  registrationNumber: r.registration_number,
  documentPath: r.document_path,
  staffNote: r.staff_note,
  submittedAt: r.submitted_at,
  professionalId: r.professional_id,
})

export async function proApplications() {
  if (remote) return unwrap(await supabase.rpc('staff_pro_applications')).map(appFromRow)
  return read(DEMO_APPS, []).sort((a, b) => (a.status === 'submitted' ? -1 : 1) - (b.status === 'submitted' ? -1 : 1))
}

/** A short-lived link to the licence file (live), or null in demo. */
export async function documentUrl(path) {
  if (!remote) return null
  const { data, error } = await supabase.storage.from('credentials').createSignedUrl(path, 300)
  if (error) throw fail('document')
  return data.signedUrl
}

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)

/** decision: 'approve' | 'changes' | 'reject'. A note is needed unless approving. */
export async function reviewApplication(staff, app, decision, note) {
  if (decision !== 'approve' && !note?.trim()) throw fail('note-needed')
  if (remote) return unwrap(await supabase.rpc('staff_review_pro_application', { p_id: app.id, p_decision: decision, p_note: note ?? '' }))
  const list = read(DEMO_APPS, [])
  let professionalId = null
  if (decision === 'approve') {
    professionalId = PROFESSIONALS_BY_ID[slug(app.name)] ? `${slug(app.name)}-${Date.now().toString(36).slice(-4)}` : slug(app.name)
    const pro = fromRow({ ...app, id: professionalId })
    write(DEMO_PROS, [...read(DEMO_PROS, []), pro])
    setDirectory([...PROFESSIONALS, pro])
  }
  writeDemoApps(
    list.map((a) =>
      a.id === app.id
        ? { ...a, status: { approve: 'approved', changes: 'changes', reject: 'rejected' }[decision], staffNote: note?.trim() || null, professionalId }
        : a,
    ),
  )
  logAction(window.localStorage, staff, `pro.${decision}`, app.name + (professionalId ? ` → ${professionalId}` : ''))
  return { status: decision, professionalId }
}

export async function staffProfessionals() {
  if (remote) return unwrap(await supabase.rpc('staff_professionals'))
  const paused = new Set(read('ld.pros.paused.demo', []))
  return [...PROFESSIONALS, ...read(DEMO_PROS, []).filter((p) => !PROFESSIONALS_BY_ID[p.id])].map((p) => ({
    id: p.id,
    name: p.name,
    title: p.title,
    specialty: p.specialty,
    registrationBody: p.registrationBody ?? null,
    registrationNumber: p.registrationNumber ?? null,
    active: !paused.has(p.id),
    email: null,
    consultations: 0,
    upcoming: 0,
  }))
}

export async function setProfessionalActive(staff, id, active) {
  if (remote) return unwrap(await supabase.rpc('staff_set_professional_active', { p_id: id, p_active: active }))
  const paused = new Set(read('ld.pros.paused.demo', []))
  if (active) paused.delete(id)
  else paused.add(id)
  write('ld.pros.paused.demo', [...paused])
  logAction(window.localStorage, staff, 'pro.active', `${id}: ${active ? 'restored' : 'paused'}`)
}

// ---------------------------------------------------------------- users
export async function findUsers(query) {
  if (query.trim().length < 3) throw fail('query-too-short')
  if (remote) return unwrap(await supabase.rpc('staff_find_users', { p_query: query.trim() }))
  const q = query.trim().toLowerCase()
  const suspended = new Set(read('ld.users.suspended.demo', []))
  const seen = new Map()
  for (const k of Object.keys(window.localStorage)) {
    const m = k.match(/^ld\.(?:household|checkins|notify|orders|familycare|inbox)\.(.+)$/)
    if (m && !seen.has(m[1])) seen.set(m[1], { id: m[1], email: `${m[1]}@demo`, name: m[1].replace(/^demo-/, '') })
  }
  return [...seen.values()]
    .filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(q))
    .slice(0, 25)
    .map((u) => ({ ...u, createdAt: null, lastSignIn: null, role: null, suspended: suspended.has(u.id), org: null, orders: 0, consultations: 0 }))
}

export async function setSuspended(staff, user, suspend, reason) {
  if (suspend && !reason?.trim()) throw fail('note-needed')
  if (remote) return unwrap(await supabase.rpc('staff_set_user_suspended', { p_user: user.id, p_suspend: suspend, p_reason: reason ?? '' }))
  const set = new Set(read('ld.users.suspended.demo', []))
  if (suspend) set.add(user.id)
  else set.delete(user.id)
  write('ld.users.suspended.demo', [...set])
  logAction(window.localStorage, staff, suspend ? 'user.suspend' : 'user.restore', `${user.email}${suspend ? `: ${reason.trim()}` : ''}`)
}
