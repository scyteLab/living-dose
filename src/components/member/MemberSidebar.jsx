import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleHelp, LogOut } from 'lucide-react'
import clsx from 'clsx'
import Logo from '@/components/brand/Logo'
import useAuth from '@/hooks/useAuth'
import { isSectionActive, memberGroups } from '@/config/memberNav'
import styles from './Member.module.css'

/** The member's sections, grouped. Desktop sidebar, and reused inside the phone menu. */
export function SectionList({ onNavigate }) {
  const { t } = useTranslation('member')
  const { pathname } = useLocation()

  return (
    <nav aria-label={t('nav.main')} className={styles.sections}>
      {memberGroups.map((group) => (
        <div key={group.key} className={styles.group}>
          {group.key !== 'main' && <p className={styles.groupLabel}>{t(`nav.groups.${group.key}`)}</p>}
          <ul className={styles.groupList}>
            {group.items.map((item) => {
              const active = isSectionActive(item, pathname)
              const Icon = item.icon
              return (
                <li key={item.key}>
                  <Link
                    to={item.path}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(styles.item, active && styles.itemOn, active && styles[`on_${item.tone}`])}
                  >
                    <span className={clsx(styles.itemIcon, styles[`tone_${item.tone}`])} aria-hidden="true">
                      <Icon size={18} strokeWidth={2} />
                    </span>
                    <span className={styles.itemText}>{t(`nav.${item.key}`)}</span>
                    {item.soon && <span className={styles.soon}>{t('nav.soon')}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export default function MemberSidebar() {
  const { t } = useTranslation('member')
  const { signOut } = useAuth()

  return (
    <aside className={styles.sidebar}>
      <Link to="/" className={styles.sideBrand} aria-label={t('nav.dashboard')}>
        <Logo />
      </Link>
      <SectionList />
      <div className={styles.sideFoot}>
        <Link to="/faq" className={styles.footLink}>
          <CircleHelp size={18} strokeWidth={2} aria-hidden="true" />
          {t('nav.help')}
        </Link>
        <button type="button" className={styles.footLink} onClick={signOut}>
          <LogOut size={18} strokeWidth={2} aria-hidden="true" />
          {t('nav.signOut')}
        </button>
      </div>
    </aside>
  )
}
