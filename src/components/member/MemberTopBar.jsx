import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Menu } from 'lucide-react'
import Logo from '@/components/brand/Logo'
import BasketButton from '@/components/shop/BasketButton'
import SearchButton from '@/components/search/SearchButton'
import NotificationBell from '@/components/inbox/NotificationBell'
import RegionMenu from '@/components/navigation/RegionMenu'
import useAuth from '@/hooks/useAuth'
import styles from './Member.module.css'

/** Slim bar above every member page: logo (phones), region, basket, profile and the menu. */
export default function MemberTopBar({ onMenu, menuOpen }) {
  const { t } = useTranslation()
  const tm = useTranslation('member').t
  const { firstName } = useAuth()
  const name = firstName || t('nav.account')

  return (
    <header className={styles.topbar}>
      <Link to="/" className={styles.topBrand} aria-label={tm('nav.dashboard')}>
        <Logo size={24} />
      </Link>
      <div className={styles.topActions}>
        <RegionMenu className={styles.wideOnly} />
        <SearchButton />
        <NotificationBell />
        <BasketButton />
        <Link to="/account" className={styles.profile} aria-label={tm('nav.profile')}>
          <span className={styles.avatar} aria-hidden="true">
            {name.charAt(0).toUpperCase()}
          </span>
          <span className={styles.profileName}>{name}</span>
        </Link>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-controls="member-menu"
          aria-label={t('nav.openMenu')}
          onClick={onMenu}
        >
          <Menu size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
