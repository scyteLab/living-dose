import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, Check, Clock, MapPin, Users } from 'lucide-react'
import styles from '@/components/screening/Screening.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { canRegister } from '@/lib/screening/results'
import { cancel, openEvents, register } from '@/lib/screening/service'

/** /screenings: upcoming mobile clinic and screening days. Anyone can look; members register. */
export default function ScreeningsPage() {
  const { t, i18n } = useTranslation('member')
  useDocumentTitle(t('screening.listTitle'))
  const { user, firstName } = useAuth()
  const [events, setEvents] = useState(null)
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(null)
  const load = useCallback(() => {
    openEvents(user?.id)
      .then(setEvents)
      .catch(() => setEvents([]))
  }, [user?.id])
  useEffect(load, [load])
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { weekday: 'long', day: 'numeric', month: 'long' })

  const act = async (fn, id) => {
    setBusy(id)
    setProblem(null)
    try {
      await fn(user.id, id, { name: firstName, email: user.email })
    } catch (err) {
      setProblem({ id, kind: err.kind ?? 'failed' })
    } finally {
      setBusy(null)
      load()
    }
  }

  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>{t('screening.listTitle')}</h1>
        <p className={styles.lead}>{t('screening.listLead')}</p>
      </header>
      {user && (
        <p>
          <Button to="/health/screenings" variant="outline" size="sm">
            {t('screening.myLink')}
          </Button>
        </p>
      )}
      {!events && <div role="status" aria-label={t('screening.loading')} />}
      {events?.length === 0 && <p className={styles.empty}>{t('screening.none')}</p>}
      {events?.length > 0 && (
        <ul className={styles.list}>
          {events.map((e) => {
            const left = e.capacity ? Math.max(0, e.capacity - e.registered) : null
            return (
              <li key={e.id} className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <p className={styles.name}>{e.title}</p>
                    <div className={styles.meta}>
                      <span>
                        <CalendarDays size={14} aria-hidden="true" /> {fmt.format(new Date(`${e.date}T12:00:00`))}
                      </span>
                      <span>
                        <Clock size={14} aria-hidden="true" /> {e.starts}–{e.ends}
                      </span>
                      <span>
                        <MapPin size={14} aria-hidden="true" /> {e.place}
                      </span>
                      {left !== null && (
                        <span>
                          <Users size={14} aria-hidden="true" /> {t('screening.placesLeft', { count: left })}
                        </span>
                      )}
                    </div>
                  </div>
                  {e.sponsor && (
                    <span className={styles.tag}>{e.private ? t('screening.forStaff', { org: e.sponsor }) : t('screening.sponsored', { org: e.sponsor })}</span>
                  )}
                </div>
                <p className={styles.note}>{t('screening.whatHappens')}</p>
                <div className={styles.actions}>
                  {!user ? (
                    <Button to="/sign-in" size="sm">
                      {t('screening.signInToRegister')}
                    </Button>
                  ) : e.mine ? (
                    <>
                      <span className={styles.registered}>
                        <Check size={16} strokeWidth={2.6} aria-hidden="true" /> {t('screening.youreIn')}
                      </span>
                      <button type="button" className={styles.link} onClick={() => act(cancel, e.id)} disabled={busy === e.id}>
                        {t('screening.cancel')}
                      </button>
                    </>
                  ) : canRegister(e) ? (
                    <Button size="sm" onClick={() => act(register, e.id)} disabled={busy === e.id}>
                      {t('screening.register')}
                    </Button>
                  ) : (
                    <span className={styles.note}>{t('screening.full')}</span>
                  )}
                  {problem?.id === e.id && (
                    <span className={styles.error} role="alert">
                      {t(`screening.errors.${problem.kind}`, t('screening.errors.failed'))}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
