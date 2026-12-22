import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bell, CalendarClock, Package, Settings, Stethoscope } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/inbox/Inbox.module.css'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { useInbox } from '@/lib/inbox/inbox'

const LOOK = {
  order: { icon: Package, tone: 'order' },
  'appt-soon': { icon: CalendarClock, tone: 'care' },
  'appt-day': { icon: CalendarClock, tone: 'care' },
  'follow-up': { icon: Stethoscope, tone: 'care' },
}

function when(iso, lang, t) {
  const mins = Math.round((Date.now() - new Date(iso)) / 60_000)
  if (mins < 1) return t('inbox.justNow')
  if (mins < 60) return t('inbox.minutesAgo', { count: mins })
  if (mins < 24 * 60) return t('inbox.hoursAgo', { count: Math.round(mins / 60) })
  return new Intl.DateTimeFormat(formatLocale(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

/** The member's inbox: order updates, consultation reminders and follow-ups. */
export default function NotificationsPage() {
  const { t, i18n } = useTranslation()
  useDocumentTitle(t('inbox.title'))
  const { user } = useAuth()
  const { items, unread, markRead } = useInbox(user?.id)
  const navigate = useNavigate()

  const open = (n) => {
    if (!n.readAt) markRead([n.id])
    navigate(n.url)
  }

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>{t('inbox.title')}</h1>
          <p className={styles.when}>{t('inbox.unread', { count: unread })}</p>
        </div>
        <div className={styles.tools}>
          {unread > 0 && (
            <button type="button" className={styles.link} onClick={() => markRead()}>
              {t('inbox.markAll')}
            </button>
          )}
          <Link to="/account/notifications" className={styles.link}>
            <Settings size={14} strokeWidth={2.2} aria-hidden="true" /> {t('inbox.settings')}
          </Link>
        </div>
      </div>

      {!items && <div role="status" aria-label={t('inbox.loading')} />}
      {items?.length === 0 && (
        <div className={styles.empty}>
          <Bell size={28} strokeWidth={1.8} aria-hidden="true" />
          <p>{t('inbox.empty')}</p>
        </div>
      )}
      {items?.length > 0 && (
        <ul className={styles.list}>
          {items.map((n) => {
            const look = LOOK[n.kind] ?? { icon: Bell, tone: 'other' }
            const Icon = look.icon
            return (
              <li key={n.id}>
                <button type="button" className={clsx(styles.item, !n.readAt && styles.unread)} onClick={() => open(n)}>
                  <span className={clsx(styles.icon, styles[`tone_${look.tone}`])} aria-hidden="true">
                    <Icon size={19} strokeWidth={2.2} />
                  </span>
                  <span className={styles.body}>
                    <span className={styles.name}>
                      {!n.readAt && <span className="sr-only">{t('inbox.new')}: </span>}
                      {n.title}
                    </span>
                    {n.body && <span className={styles.text}>{n.body}</span>}
                    <span className={styles.when}>{when(n.createdAt, i18n.language, t)}</span>
                  </span>
                  {!n.readAt && <span className={styles.dot} aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
