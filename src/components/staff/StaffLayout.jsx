import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Ambulance,
  Building2,
  ArrowLeft,
  BookOpenText,
  ClipboardCheck,
  FileClock,
  Flag,
  LayoutDashboard,
  Package,
  Presentation,
  Stethoscope,
  BadgeCheck,
  Users,
  Store,
  UsersRound,
  Video,
} from 'lucide-react'
import clsx from 'clsx'
import Logo from '@/components/brand/Logo'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import { isDemo, updateProfile } from '@/lib/auth'
import { areaForPath, roleCan, ROLES, staffRole } from '@/lib/staff/access'
import styles from './Staff.module.css'

const NAV = [
  { to: '/staff', id: 'overview', area: 'overview', icon: LayoutDashboard, end: true },
  { to: '/staff/orders', id: 'orders', area: 'orders', icon: Package },
  { to: '/staff/catalogue', id: 'catalogue', area: 'catalogue', icon: Store },
  { to: '/staff/recipes', id: 'recipes', area: 'recipes', icon: BookOpenText },
  { to: '/staff/appointments', id: 'appointments', area: 'appointments', icon: Video },
  { to: '/staff/moderation', id: 'moderation', area: 'moderation', icon: Flag },
  { to: '/staff/content', id: 'content', area: 'review', icon: ClipboardCheck },
  { to: '/staff/waitlist', id: 'waitlist', area: 'waitlist', icon: Ambulance },
  { to: '/staff/professionals', id: 'professionals', area: 'professionals', icon: BadgeCheck },
  { to: '/staff/users', id: 'users', area: 'users', icon: Users },
  { to: '/staff/screenings', id: 'screenings', area: 'screening', icon: Stethoscope },
  { to: '/staff/organisations', id: 'organisations', area: 'organisations', icon: Building2 },
  { to: '/staff/pitch', id: 'pitch', area: 'pitch', icon: Presentation },
  { to: '/staff/activity', id: 'activity', area: 'activity', icon: FileClock },
  { to: '/staff/team', id: 'team', area: 'team', icon: UsersRound },
]

/** Shell for /staff: only staff get past the gate, and each role only sees its own areas. */
export default function StaffLayout() {
  const { t } = useTranslation('staff')
  const { user, firstName } = useAuth()
  const { pathname } = useLocation()
  const role = staffRole(user)

  if (!role) {
    return (
      <main className={styles.gate}>
        <Logo size={24} />
        <h1 className={styles.gateTitle}>{t('gate.title')}</h1>
        <p className={styles.muted}>{t('gate.body')}</p>
        <p className={styles.gateNote}>{isDemo ? t('gate.demo') : t('gate.live')}</p>
        <div className={styles.gateActions}>
          {isDemo && <Button onClick={() => updateProfile(user, { demoStaff: true })}>{t('gate.enableDemo')}</Button>}
          <Button to="/" variant="outline">
            {t('gate.home')}
          </Button>
        </div>
      </main>
    )
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link to="/staff" className={styles.brand} aria-label={t('title')}>
          <Logo size={20} />
          <span className={styles.brandTag}>{t('title')}</span>
        </Link>
        <nav aria-label={t('nav.label')} className={styles.nav}>
          {NAV.filter((n) => roleCan(role, n.area)).map(({ to, id, icon: Icon, end }) => (
            <NavLink key={id} to={to} end={end} className={({ isActive }) => clsx(styles.navLink, isActive && styles.navOn)}>
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              {t(`nav.${id}`)}
            </NavLink>
          ))}
        </nav>
        <div className={styles.sideFoot}>
          <p className={styles.small}>{t('signedInAs', { name: firstName || user.phone || user.email })}</p>
          <p className={styles.roleTag}>{t(`roles.${role}`)}</p>
          {isDemo && (
            <label className={styles.small}>
              {t('previewAs')}
              <select className={styles.roleSelect} value={role} onChange={(e) => updateProfile(user, { demoStaff: true, demoStaffRole: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`roles.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Link to="/" className={styles.backLink}>
            <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
            {t('backToSite')}
          </Link>
        </div>
      </aside>
      <main className={styles.main} id="main">
        {isDemo && <p className={styles.demo}>{t('demoBanner')}</p>}
        <Suspense fallback={<div className={styles.loading} role="status" />}>
          {roleCan(role, areaForPath(pathname)) ? (
            <Outlet />
          ) : (
            <div className={styles.page}>
              <h1 className={styles.title}>{t('noArea.title')}</h1>
              <p className={styles.muted}>{t('noArea.body', { role: t(`roles.${role}`) })}</p>
              <p>
                <Button to="/staff" variant="outline">
                  {t('noArea.back')}
                </Button>
              </p>
            </div>
          )}
        </Suspense>
      </main>
    </div>
  )
}
