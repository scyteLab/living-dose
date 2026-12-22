/**
 * Who can open the staff console, and which parts of it.
 *  Live: the role is in app_metadata, which only the server can set
 *        (members can edit their own user_metadata, so it is never trusted).
 *        The same table lives on the server (staff_can in 0022_staff_roles.sql),
 *        which is what really protects the data; this one only shapes the screens.
 *  Demo: a clearly labelled switch sets a demo-only staff flag and role.
 */
import { isDemo } from '@/lib/auth'

/** Roles from the owner's document, in the order the Team page lists them. */
export const ROLES = ['admin', 'health', 'nutrition', 'marketplace', 'finance', 'content', 'support']

/** What each role can open. 'staff' is the older all-areas role (everything but Team). */
const AREAS = {
  health: ['appointments', 'review', 'screening', 'professionals'],
  nutrition: ['recipes', 'review'],
  marketplace: ['orders', 'orders.update', 'catalogue'],
  finance: ['orders', 'pitch'],
  content: ['recipes', 'moderation'],
  support: ['orders', 'orders.update', 'appointments', 'moderation', 'waitlist', 'screening', 'users'],
}

export const STAFF_ROLES = ['staff', ...ROLES]

export function staffRole(user) {
  if (!user) return null
  const role = user.app_metadata?.role
  if (STAFF_ROLES.includes(role)) return role
  if (isDemo && user.user_metadata?.demoStaff === true) {
    const demoRole = user.user_metadata?.demoStaffRole
    return ROLES.includes(demoRole) ? demoRole : 'admin'
  }
  return null
}

export const isStaff = (user) => staffRole(user) !== null

/** Can this role use an area? ('overview' is for everyone on the team.) */
export function roleCan(role, area) {
  if (!role) return false
  if (area === 'overview') return true
  if (role === 'admin') return true
  if (role === 'staff') return area !== 'team'
  return (AREAS[role] ?? []).includes(area)
}

export const canStaff = (user, area) => roleCan(staffRole(user), area)

/** Which area a /staff address belongs to. */
export function areaForPath(pathname) {
  const part = pathname.replace(/^\/staff\/?/, '').split('/')[0]
  if (!part) return 'overview'
  if (part === 'screenings') return 'screening'
  return part === 'content' ? 'review' : part
}
