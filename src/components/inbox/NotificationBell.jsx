import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bell } from 'lucide-react'
import shop from '@/components/shop/Shop.module.css'
import useAuth from '@/hooks/useAuth'
import { useInbox } from '@/lib/inbox/inbox'

/** Bell in the header with the number of unread notifications. Only for signed-in members. */
export default function NotificationBell() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { unread } = useInbox(user?.id)
  if (!user) return null
  return (
    <Link to="/notifications" className={shop.basketButton} aria-label={unread ? t('inbox.openCount', { count: unread }) : t('inbox.open')}>
      <Bell size={19} strokeWidth={2.2} aria-hidden="true" />
      {unread > 0 && (
        <span className={shop.basketCount} aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  )
}
