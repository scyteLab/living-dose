/**
 * Staff → Team (super admin only): who is on the team and what role each has.
 * Live: server functions staff_team and staff_set_role (migration 0022), which
 * check the caller is a super admin and write the activity log.
 * Demo: a list kept in this browser.
 */
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/serverError'
import { logAction } from './api'
import { ROLES } from './access'

const remote = isSupabaseConfigured
const DEMO_KEY = 'ld.staff.team.demo'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Check the add form. Returns an error key or null. */
export function checkMember({ email, role }) {
  if (typeof email !== 'string' || !EMAIL.test(email.trim())) return 'email'
  if (!ROLES.includes(role)) return 'role'
  return null
}

export const sortTeam = (list) => [...list].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.email.localeCompare(b.email))

function readDemo(storage, me) {
  let list
  try {
    list = JSON.parse(storage.getItem(DEMO_KEY)) ?? []
  } catch {
    list = []
  }
  if (me?.email && !list.some((m) => m.email === me.email)) list = [{ email: me.email, name: me.name, role: 'admin', you: true }, ...list]
  return list
}

/** Everyone with a staff role. `me` = { email, name } marks your own row. */
export async function listTeam(me) {
  if (!remote) return sortTeam(readDemo(window.localStorage, me)).map((m) => ({ ...m, you: m.email === me?.email }))
  const rows = unwrap(await supabase.rpc('staff_team'))
  return sortTeam(
    rows.map((r) => ({
      email: r.email,
      name: r.name || '',
      role: r.role,
      lastSignIn: r.last_sign_in,
      you: r.email?.toLowerCase() === me?.email?.toLowerCase(),
    })),
  )
}

/** Give, change or remove (role 'none') a staff role. */
export async function setRole(staff, me, email, role) {
  const clean = email.trim().toLowerCase()
  if (!remote) {
    const storage = window.localStorage
    const list = readDemo(storage, me)
    if (clean === me?.email?.toLowerCase()) throw Object.assign(new Error('own-role'), { kind: 'own-role' })
    const old = list.find((m) => m.email === clean)
    const next =
      role === 'none' ? list.filter((m) => m.email !== clean) : [...list.filter((m) => m.email !== clean), { email: clean, name: old?.name ?? '', role }]
    storage.setItem(DEMO_KEY, JSON.stringify(next.filter((m) => !m.you)))
    logAction(storage, staff, 'team.role', `${clean}: ${old?.role ?? 'none'} → ${role}`)
    return
  }
  unwrap(await supabase.rpc('staff_set_role', { p_email: clean, p_role: role }))
}
