import { Suspense, useCallback, useState } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import useSync from '@/hooks/useSync'
import OfflineBanner from '@/components/system/OfflineBanner'
import { useTranslation } from 'react-i18next'
import Navbar from '@/components/navigation/Navbar'
import TabBar from '@/components/navigation/TabBar'
import Footer from '@/components/navigation/Footer'
import MobileMenu from '@/components/navigation/MobileMenu'
import MemberSidebar from '@/components/member/MemberSidebar'
import MemberTopBar from '@/components/member/MemberTopBar'
import MemberTabBar from '@/components/member/MemberTabBar'
import ReadAloud from '@/components/simple/ReadAloud'
import useAuth from '@/hooks/useAuth'
import { useCatalogVersion } from '@/lib/catalog/catalog'
import { useSimpleView, useSimpleViewClass } from '@/lib/simple/view'
import styles from './AppShell.module.css'

/**
 * Visitors get the website: top navigation, footer and the public tab bar.
 * Signed-in members get their own app: a sidebar of "My" sections on desktop,
 * and a slim top bar, tab bar and full menu on phones.
 */
export default function AppShell() {
  const { version: syncVersion } = useSync()
  const catalogVersion = useCatalogVersion()
  const { t } = useTranslation()
  const { user } = useAuth()
  const [simple] = useSimpleView(user?.id)
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useSimpleViewClass(simple)

  const page = (
    <main id="main" className={user ? styles.memberMain : styles.main}>
      <Suspense
        fallback={
          <div className={styles.loading} role="status">
            {t('common.loading')}
          </div>
        }
      >
        {/* Reloads the page's data when newer data arrives from another device */}
        <Outlet key={`${syncVersion}-${catalogVersion}`} />
      </Suspense>
    </main>
  )

  return (
    <div className={user ? styles.memberShell : styles.shell}>
      <a href="#main" className={styles.skip}>
        {t('nav.skip')}
      </a>

      {user ? (
        <>
          <MemberSidebar />
          <div className={styles.memberBody}>
            <MemberTopBar onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
            {page}
          </div>
          <MemberTabBar onMore={() => setMenuOpen(true)} moreOpen={menuOpen} />
          <MobileMenu id="member-menu" open={menuOpen} onClose={closeMenu} />
        </>
      ) : (
        <>
          <Navbar />
          {page}
          <Footer />
          <TabBar />
        </>
      )}

      {/* New pages open at the top; Back returns to where you were */}
      <OfflineBanner />
      {/* Simple view: a Read to me button on every page (Home has its own, larger one) */}
      {simple && pathname !== '/' && <ReadAloud floating />}
      <ScrollRestoration />
    </div>
  )
}
