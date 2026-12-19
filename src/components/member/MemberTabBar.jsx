import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HeartPulse, LayoutDashboard, LayoutGrid, ScanLine, ShoppingBag } from 'lucide-react'
import clsx from 'clsx'
import { isSectionActive, memberSections } from '@/config/memberNav'
import tabStyles from '@/components/navigation/TabBar.module.css'

const byKey = Object.fromEntries(memberSections.map((s) => [s.key, s]))
const TABS = [
  { ...byKey.dashboard, icon: LayoutDashboard },
  { ...byKey.health, icon: HeartPulse },
  { key: 'scan', path: '/scan', icon: ScanLine, featured: true },
  { ...byKey.food, icon: ShoppingBag },
]

/** Phone tab bar for members: Home, Health, Snap, Food and More (all sections). */
export default function MemberTabBar({ onMore, moreOpen }) {
  const { t } = useTranslation('member')
  const { pathname } = useLocation()

  return (
    <nav className={tabStyles.tabbar} aria-label={t('nav.main')}>
      {TABS.map((tab) => {
        const Icon = tab.icon
        if (tab.featured) {
          return (
            <Link key={tab.key} to={tab.path} className={tabStyles.fab} aria-label={t('nav.scan')}>
              <Icon size={26} strokeWidth={2} aria-hidden="true" />
            </Link>
          )
        }
        const active = isSectionActive(tab, pathname)
        return (
          <Link
            key={tab.key}
            to={tab.path}
            aria-current={active ? 'page' : undefined}
            className={clsx(tabStyles.tab, active && tabStyles[`active_${tab.tone}`])}
          >
            <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
            <span>{t(`nav.short.${tab.key}`)}</span>
          </Link>
        )
      })}
      <button type="button" className={clsx(tabStyles.tab, tabStyles.tabButton)} aria-expanded={moreOpen} aria-controls="member-menu" onClick={onMore}>
        <LayoutGrid size={24} strokeWidth={1.8} aria-hidden="true" />
        <span>{t('nav.short.more')}</span>
      </button>
    </nav>
  )
}
