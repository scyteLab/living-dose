import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarClock, ChevronRight, FilePen, Search, Share2, Users } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import Tag from '@/components/ui/Tag'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatDay } from '@/lib/care/format'
import { clientsFrom, searchClients } from '@/lib/pro/clients'
import { proAppointments } from '@/lib/pro/service'
import { formatLocale } from '@/i18n'

/** Everyone the professional has seen or is due to see. */
export default function ProClients() {
  const pro = useOutletContext()
  const { t, i18n } = useTranslation('pro')
  useDocumentTitle(t('clients.title'))
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [now] = useState(() => new Date())

  useEffect(() => {
    let alive = true
    proAppointments(pro.id)
      .then((l) => alive && setList(l))
      .catch(() => alive && setList([]))
    return () => {
      alive = false
    }
  }, [pro.id])

  if (!list) return <div className={styles.loading} role="status" aria-label={t('clients.title')} />

  const locale = formatLocale(i18n.language)
  const clients = clientsFrom(list, now)
  const shown = searchClients(clients, q)

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.title}>{t('clients.title')}</h1>
        <div className={styles.search}>
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <label htmlFor="client-search" className="sr-only">
            {t('clients.search')}
          </label>
          <input id="client-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('clients.search')} />
        </div>
      </div>

      <ul className={styles.stats}>
        <li className={styles.stat}>
          <p className={styles.statValue}>{clients.length}</p>
          <p className={styles.statLabel}>{t('clients.stats.total')}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{clients.filter((c) => c.next).length}</p>
          <p className={styles.statLabel}>{t('clients.stats.booked')}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{clients.filter((c) => c.followUpDue).length}</p>
          <p className={styles.statLabel}>{t('clients.stats.followUp')}</p>
        </li>
      </ul>

      {shown.length === 0 ? (
        <p className={styles.empty}>
          <Users size={20} strokeWidth={2} aria-hidden="true" /> {clients.length ? t('clients.noMatch') : t('clients.empty')}
        </p>
      ) : (
        <ul className={styles.apptList}>
          {shown.map((c) => (
            <li key={c.userId}>
              <Link to={`/pro/clients/${c.userId}`} className={styles.apptRow}>
                <span className={styles.apptMain}>
                  <strong>{c.name || t('schedule.member')}</strong>
                  <span className={styles.small}>
                    {t('clients.count', { count: c.consultations })}
                    {c.last && ` · ${t('clients.lastSeen', { date: formatDay(c.last.start, locale) })}`}
                  </span>
                </span>
                <span className={styles.apptTags}>
                  {c.next && (
                    <Tag tone="sky">
                      <CalendarClock size={12} strokeWidth={2.4} aria-hidden="true" /> {formatDay(c.next.start, locale)}
                    </Tag>
                  )}
                  {c.followUpDue && <Tag tone="ember">{t('clients.followUpDue')}</Tag>}
                  {c.summaryDue && (
                    <Tag tone="ember">
                      <FilePen size={12} strokeWidth={2.4} aria-hidden="true" /> {t('schedule.summaryDue')}
                    </Tag>
                  )}
                  {c.sharesResults && (
                    <Tag tone="leaf">
                      <Share2 size={12} strokeWidth={2.4} aria-hidden="true" /> {t('schedule.results')}
                    </Tag>
                  )}
                </span>
                <ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.small}>{t('clients.privacy')}</p>
    </div>
  )
}
