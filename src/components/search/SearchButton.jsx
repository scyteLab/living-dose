import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import shop from '@/components/shop/Shop.module.css'

const typing = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

/** Round search button for the headers. On a keyboard, "/" or Ctrl+K opens search too. */
export default function SearchButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    const onKey = (e) => {
      const slash = e.key === '/' && !typing(document.activeElement)
      const ctrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'
      if ((slash || ctrlK) && pathname !== '/search') {
        e.preventDefault()
        navigate('/search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, pathname])

  return (
    <Link to="/search" className={shop.basketButton} aria-label={t('search.open')} title={t('search.open')}>
      <Search size={19} strokeWidth={2.2} aria-hidden="true" />
    </Link>
  )
}
