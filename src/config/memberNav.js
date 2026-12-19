import {
  Activity,
  BookOpen,
  HeartHandshake,
  HeartPulse,
  LayoutDashboard,
  Salad,
  ShoppingBag,
  Stethoscope,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react'

/**
 * The signed-in member's sections, as set out in the owner's brief:
 * My Dashboard, My Health, My Nutrition, My Care, My Food, My Wellness,
 * My Wallet, My Community, My Learning, My Progress and My Profile
 * (plus My Family for family helpers).
 *
 * `match` lists other paths that belong to the section, so it stays highlighted there.
 * `soon` sections are shown so the full structure is visible, marked "Coming soon".
 */
export const memberGroups = [
  {
    key: 'main',
    items: [{ key: 'dashboard', path: '/', icon: LayoutDashboard, tone: 'leaf' }],
  },
  {
    key: 'health',
    items: [
      { key: 'health', path: '/health', icon: HeartPulse, tone: 'sky', match: ['/check-in'] },
      { key: 'progress', path: '/progress', icon: TrendingUp, tone: 'leaf' },
      { key: 'care', path: '/care', icon: Stethoscope, tone: 'sky' },
    ],
  },
  {
    key: 'food',
    items: [
      { key: 'nutrition', path: '/nutrition', icon: Salad, tone: 'ember', match: ['/plan', '/scan'] },
      { key: 'food', path: '/shop', icon: ShoppingBag, tone: 'leaf', match: ['/basket', '/checkout', '/orders'] },
    ],
  },
  {
    key: 'living',
    items: [
      { key: 'wellness', path: '/wellness', icon: Activity, tone: 'plum', match: ['/challenges'] },
      { key: 'community', path: '/community', icon: Users, tone: 'plum' },
      { key: 'learning', path: '/learn', icon: BookOpen, tone: 'leaf' },
    ],
  },
  {
    key: 'you',
    items: [
      { key: 'family', path: '/family', icon: HeartHandshake, tone: 'sky' },
      { key: 'wallet', path: '/wallet', icon: Wallet, tone: 'ember', soon: true },
      { key: 'profile', path: '/account', icon: UserRound, tone: 'leaf' },
    ],
  },
]

export const memberSections = memberGroups.flatMap((g) => g.items)

/** Is this section the current page? */
export function isSectionActive(item, pathname) {
  const under = (p) => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`))
  return under(item.path) || (item.match ?? []).some(under)
}

/** Phone tab bar for members. "more" opens the full menu. */
export const memberTabs = ['dashboard', 'health', 'scan', 'food', 'more']
