import { useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ChevronRight, ClipboardList } from 'lucide-react'
import ProDocuments from '@/components/checkin/ProDocuments'
import ProHistory from '@/components/checkin/ProHistory'
import styles from '@/components/staff/Staff.module.css'
import own from './ProClient.module.css'
import Tag from '@/components/ui/Tag'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { followUpDate } from '@/lib/care/carePlan'
import { formatDay, formatTime } from '@/lib/care/format'
import { clientHistory, clientsFrom } from '@/lib/pro/clients'
import { proAppointments, proConsultation } from '@/lib/pro/service'
import { formatLocale } from '@/i18n'

const STATUS_TONE = { completed: 'leaf', booked: 'sky', no_show: 'ember', cancelled: 'ember' }

/** One client: their consultations with this professional, care plans and what they've shared. */
export default function ProClient() {
  const pro = useOutletContext()
  const { userId } = useParams()
  const { t, i18n } = useTranslation('pro')
  const tc = useTranslation('care').t
  const [list, setList] = useState(null)
  const [shared, setShared] = useState(null)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let alive = true
    proAppointments(pro.id)
      .then((l) => {
        if (!alive) return
        setList(l)
        // What the member shared, through their most recent booking that shares results
        const latestShared = clientHistory(l, userId).find((a) => a.shareResults && a.status !== 'cancelled')
        if (latestShared) proConsultation(pro.id, latestShared.id).then((d) => alive && setShared({ ...d, apptId: latestShared.id }))
        else setShared(false)
      })
      .catch(() => alive && setList([]))
    return () => {
      alive = false
    }
  }, [pro.id, userId])

  const client = list && clientsFrom(list, now).find((c) => c.userId === userId)
  useDocumentTitle(client?.name || t('clients.title'))

  if (!list) return <div className={styles.loading} role="status" aria-label={t('clients.title')} />
  if (!client) {
    return (
      <div className={styles.page}>
        <p className={styles.empty}>{t('clients.notFound')}</p>
        <Link to="/pro/clients" className={styles.backLink}>
          {t('clients.back')}
        </Link>
      </div>
    )
  }

  const locale = formatLocale(i18n.language)
  const history = clientHistory(list, userId)
  const short = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

  return (
    <div className={styles.page}>
      <Link to="/pro/clients" className={styles.backLink}>
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
        {t('clients.back')}
      </Link>
      <h1 className={styles.title}>{client.name || t('schedule.member')}</h1>

      <ul className={styles.stats}>
        <li className={styles.stat}>
          <p className={styles.statValue}>{client.consultations}</p>
          <p className={styles.statLabel}>{t('clients.stats.consultations')}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{client.last ? short(client.last.start) : '–'}</p>
          <p className={styles.statLabel}>{t('clients.stats.last')}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{client.next ? short(client.next.start) : '–'}</p>
          <p className={styles.statLabel}>{t('clients.stats.next')}</p>
        </li>
      </ul>

      <div className={styles.consultGrid}>
        <div className={styles.consultMain}>
          <section className={styles.panel}>
            <h2 className={styles.dayTitle}>{t('clients.history')}</h2>
            <ul className={own.history}>
              {history.map((a) => {
                const due = a.summary && followUpDate(a.summary)
                const summaryDue = !a.summary && (a.status === 'completed' || (a.status === 'booked' && new Date(a.start) < now))
                return (
                  <li key={a.id}>
                    <Link to={`/pro/consultations/${a.id}`} className={own.row}>
                      <span className={own.top}>
                        <strong>{short(a.start)}</strong>
                        <span className={styles.small}>
                          {formatTime(a.start, locale)} · {tc(`typesLong.${a.type}`)} · {tc(`book.topics.${a.topic}`)}
                        </span>
                        <Tag tone={STATUS_TONE[a.status] ?? 'sky'}>{t(`consult.statuses.${a.status}`)}</Tag>
                        {summaryDue && <Tag tone="ember">{t('schedule.summaryDue')}</Tag>}
                        <ChevronRight size={18} strokeWidth={2} className={own.chev} aria-hidden="true" />
                      </span>
                      {a.summary && (
                        <span className={own.plan}>
                          <ClipboardList size={14} strokeWidth={2.2} aria-hidden="true" />
                          <span>
                            {a.summary.summary.length > 180 ? `${a.summary.summary.slice(0, 180)}…` : a.summary.summary}
                            {due && <em> · {t('clients.followUpOn', { date: short(due.toISOString()) })}</em>}
                          </span>
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        <aside className={styles.consultSide}>
          {shared === null ? null : shared ? (
            <>
              {shared.results && (
                <section className={styles.panel}>
                  <h2 className={styles.dayTitle}>{t('consult.results')}</h2>
                  <p className={styles.scoreLine}>
                    <strong>{shared.results.score}</strong> / 100 · {t('consult.checkedOn', { date: formatDay(shared.results.createdAt, locale) })}
                  </p>
                </section>
              )}
              <ProHistory checkins={shared.checkins} scores={shared.scores} />
              <ProDocuments appointmentId={shared.apptId} />
            </>
          ) : (
            <section className={styles.panel}>
              <p className={styles.muted}>{t('clients.notShared')}</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
