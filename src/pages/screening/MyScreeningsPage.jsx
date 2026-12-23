import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarDays, MapPin, Phone, Stethoscope } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/screening/Screening.module.css'
import { ExplainFold } from '@/components/readings/ReadingExplainer'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { bmiOf, lagosToday, referralLink, URGENT } from '@/lib/screening/results'
import { cancel, myScreenings } from '@/lib/screening/service'

const tone = (flags, prefix) => {
  const f = flags.filter((x) => x.startsWith(prefix))
  if (!f.length) return styles.ok
  return f.some((x) => URGENT.includes(x) || x.endsWith('High') || x === 'bmiObese') ? styles.alert : styles.watch
}

function Results({ s, userId }) {
  const { t } = useTranslation('member')
  const r = s.results
  const flags = s.flags ?? []
  const bmi = bmiOf(r)
  const at = s.recordedAt ?? `${s.date}T12:00:00`
  return (
    <>
      <dl className={styles.values}>
        {r.systolic != null && (
          <div className={clsx(styles.value, tone(flags, 'bp'))}>
            <dt>{t('screening.bp')}</dt>
            <dd>
              {r.systolic}/{r.diastolic} <small>mmHg</small>
            </dd>
          </div>
        )}
        {r.sugar != null && (
          <div className={clsx(styles.value, tone(flags, 'sugar'))}>
            <dt>{t(`screening.sugar.${r.sugarType ?? 'random'}`)}</dt>
            <dd>
              {r.sugar} <small>mg/dL</small>
            </dd>
          </div>
        )}
        {r.weightKg != null && (
          <div className={styles.value}>
            <dt>{t('screening.weight')}</dt>
            <dd>{r.weightKg} kg</dd>
          </div>
        )}
        {bmi != null && (
          <div className={clsx(styles.value, tone(flags, 'bmi'))}>
            <dt>BMI</dt>
            <dd>{bmi}</dd>
          </div>
        )}
        {r.waistCm != null && (
          <div className={styles.value}>
            <dt>{t('screening.waist')}</dt>
            <dd>{r.waistCm} cm</dd>
          </div>
        )}
      </dl>
      {flags.length ? (
        <ul className={styles.flags}>
          {flags.map((f) => (
            <li key={f} className={URGENT.includes(f) ? styles.flagUrgent : undefined}>
              {t(`screening.flags.${f}`)}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.allGood}>{t('screening.allGood')}</p>
      )}
      {r.notes && <p className={styles.note}>{t('screening.clinicNote', { note: r.notes })}</p>}
      <div className={styles.explained}>
        {r.systolic != null && r.diastolic != null && (
          <ExplainFold kind="bp" input={{ systolic: r.systolic, diastolic: r.diastolic }} userId={userId} at={at} />
        )}
        {r.sugar != null && <ExplainFold kind="sugar" input={{ sugar: r.sugar, context: r.sugarType ?? 'random' }} userId={userId} at={at} />}
        {bmi != null && <ExplainFold kind="bmi" input={{ weightKg: r.weightKg, heightCm: r.heightCm }} userId={userId} at={at} />}
        {r.waistCm != null && r.heightCm != null && <ExplainFold kind="waist" input={{ waistCm: r.waistCm, heightCm: r.heightCm }} userId={userId} at={at} />}
      </div>
    </>
  )
}

function Referral({ s }) {
  const { t } = useTranslation('member')
  if (!s.referral || s.referral === 'none') return null
  if (s.referral === 'urgent')
    return (
      <div className={clsx(styles.referral, styles.referralUrgent)} role="alert">
        <strong>{t('screening.referral.urgentTitle')}</strong>
        <span>{t('screening.referral.urgentBody')}</span>
        {s.referralNote && <span>{s.referralNote}</span>}
        <a href="tel:112" className={styles.call}>
          <Phone size={15} strokeWidth={2.4} aria-hidden="true" /> {t('screening.referral.call')}
        </a>
      </div>
    )
  return (
    <div className={styles.referral}>
      <strong>{t(`screening.referral.${s.referral}Title`)}</strong>
      <span>{t(`screening.referral.${s.referral}Body`)}</span>
      {s.referralNote && <span>{t('screening.referral.note', { note: s.referralNote })}</span>}
      <Button to={referralLink(s.referral)} size="sm">
        <Stethoscope size={15} strokeWidth={2.2} aria-hidden="true" /> {t(`screening.referral.${s.referral}Book`)}
      </Button>
    </div>
  )
}

/** /health/screenings: the member's clinic days, results, what they mean and what to do next. */
export default function MyScreeningsPage() {
  const { t, i18n } = useTranslation('member')
  useDocumentTitle(t('screening.myTitle'))
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const load = useCallback(() => {
    myScreenings(user.id)
      .then(setList)
      .catch(() => setList([]))
  }, [user.id])
  useEffect(load, [load])
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
  const today = lagosToday()
  const upcoming = (list ?? []).filter((s) => !s.results && s.date >= today && s.status !== 'cancelled')
  const done = (list ?? []).filter((s) => s.results)

  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>{t('screening.myTitle')}</h1>
        <p className={styles.lead}>{t('screening.myLead')}</p>
      </header>
      {!list && <div role="status" aria-label={t('screening.loading')} />}

      {upcoming.length > 0 && (
        <section className={styles.list} aria-labelledby="scr-upcoming">
          <h2 id="scr-upcoming" className={styles.h2}>
            {t('screening.upcoming')}
          </h2>
          {upcoming.map((s) => (
            <div key={s.eventId} className={styles.card}>
              <p className={styles.name}>{s.title}</p>
              <div className={styles.meta}>
                <span>
                  <CalendarDays size={14} aria-hidden="true" /> {fmt.format(new Date(`${s.date}T12:00:00`))}, {s.starts}–{s.ends}
                </span>
                <span>
                  <MapPin size={14} aria-hidden="true" /> {s.place}
                </span>
              </div>
              <p className={styles.note}>{t('screening.prepare')}</p>
              <button
                type="button"
                className={styles.link}
                style={{ justifySelf: 'start' }}
                onClick={async () => {
                  await cancel(user.id, s.eventId).catch(() => {})
                  load()
                }}
              >
                {t('screening.cancel')}
              </button>
            </div>
          ))}
        </section>
      )}

      {done.length > 0 && (
        <section className={styles.list} aria-labelledby="scr-results">
          <h2 id="scr-results" className={styles.h2}>
            {t('screening.results')}
          </h2>
          {done.map((s) => (
            <div key={s.eventId} className={styles.card}>
              <div className={styles.cardHead}>
                <div>
                  <p className={styles.name}>{s.title}</p>
                  <div className={styles.meta}>
                    <span>
                      <CalendarDays size={14} aria-hidden="true" /> {fmt.format(new Date(`${s.date}T12:00:00`))}
                    </span>
                    <span>
                      <MapPin size={14} aria-hidden="true" /> {s.place}
                    </span>
                  </div>
                </div>
              </div>
              <Referral s={s} />
              <Results s={s} userId={user.id} />
            </div>
          ))}
          <p className={styles.note}>{t('screening.resultsNote')}</p>
        </section>
      )}

      {list?.length === 0 && (
        <div className={styles.empty}>
          <p>{t('screening.myEmpty')}</p>
        </div>
      )}
      <p>
        <Link to="/screenings">{t('screening.seeUpcoming')}</Link>
      </p>
    </div>
  )
}
