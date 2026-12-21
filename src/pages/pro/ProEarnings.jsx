import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Download, Info } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { earnings, earningsCsv } from '@/lib/pro/clients'
import { proAppointments } from '@/lib/pro/service'
import { formatPrice } from '@/lib/shop/money'
import { formatLocale } from '@/i18n'

function download(name, text) {
  const url = URL.createObjectURL(new Blob([String.fromCharCode(0xfeff), text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Earnings: fees from consultations that took place, by month, and what's booked ahead. */
export default function ProEarnings() {
  const pro = useOutletContext()
  const { t, i18n } = useTranslation('pro')
  const tc = useTranslation('care').t
  useDocumentTitle(t('earnings.title'))
  const [list, setList] = useState(null)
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

  if (!list) return <div className={styles.loading} role="status" aria-label={t('earnings.title')} />

  const locale = formatLocale(i18n.language)
  const report = earnings(list, now, 6)
  const monthName = (key) => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(`${key}-15T12:00:00Z`))
  const max = Math.max(1, ...report.months.map((m) => m.earned))
  const tm = report.thisMonth
  const cols = ['month', 'completed', 'earned', 'noShows', 'cancelled', 'upcoming', 'booked']
  const labels = Object.fromEntries(cols.map((c) => [c, t(`earnings.cols.${c}`)]))

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.title}>{t('earnings.title')}</h1>
        <Button variant="outline" size="sm" onClick={() => download(`living-dose-earnings-${tm.month}.csv`, earningsCsv(report, labels))}>
          <Download size={16} strokeWidth={2} aria-hidden="true" />
          {t('earnings.download')}
        </Button>
      </div>

      <ul className={styles.stats}>
        <li className={styles.stat}>
          <p className={styles.statValue}>{formatPrice(tm.earned)}</p>
          <p className={styles.statLabel}>{t('earnings.stats.thisMonth', { month: monthName(tm.month) })}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{tm.completed}</p>
          <p className={styles.statLabel}>{t('earnings.stats.completed')}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{formatPrice(report.upcoming.fees)}</p>
          <p className={styles.statLabel}>{t('earnings.stats.upcoming', { count: report.upcoming.count })}</p>
        </li>
        <li className={styles.stat}>
          <p className={styles.statValue}>{formatPrice(report.total.earned)}</p>
          <p className={styles.statLabel}>{t('earnings.stats.sixMonths')}</p>
        </li>
      </ul>

      <section className={styles.panel}>
        <h2 className={styles.dayTitle}>{t('earnings.byMonth')}</h2>
        <ul className={styles.bars}>
          {report.months.map((m) => (
            <li key={m.month}>
              <span className={styles.barLabel}>{monthName(m.month)}</span>
              <span className={styles.barTrack} aria-hidden="true">
                <span style={{ width: `${(m.earned / max) * 100}%` }} />
              </span>
              <span className={styles.barValue}>{formatPrice(m.earned)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.dayTitle}>{t('earnings.byType', { month: monthName(tm.month) })}</h2>
        <ul className={styles.bars}>
          {['video', 'voice', 'chat'].map((type) => (
            <li key={type}>
              <span className={styles.barLabel}>{tc(`types.${type}`)}</span>
              <span className={styles.barTrack} aria-hidden="true">
                <span style={{ width: `${tm.earned ? (tm.byType[type] / tm.earned) * 100 : 0}%` }} />
              </span>
              <span className={styles.barValue}>{formatPrice(tm.byType[type])}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c} scope="col">
                  {labels[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...report.months].reverse().map((m) => (
              <tr key={m.month}>
                <td>{monthName(m.month)}</td>
                <td>{m.completed}</td>
                <td>{formatPrice(m.earned)}</td>
                <td>{m.noShows}</td>
                <td>{m.cancelled}</td>
                <td>{m.upcoming}</td>
                <td>{formatPrice(m.booked)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className={styles.guide}>
        <Info size={18} strokeWidth={2} aria-hidden="true" />
        {t('earnings.note')}
      </p>
    </div>
  )
}
