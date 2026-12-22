import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Building2, Trophy } from 'lucide-react'
import styles from './WorkChallenges.module.css'
import Button from '@/components/ui/Button'
import { formatLocale } from '@/i18n'
import { challengeState, joinChallenge, leaveChallenge, myChallenges } from '@/lib/org/wellness'

/** Workplace wellness challenges for members whose organisation runs them. Nothing shows otherwise. */
export default function WorkChallenges({ userId }) {
  const { t, i18n } = useTranslation('member')
  const [list, setList] = useState([])
  const [busy, setBusy] = useState(null)
  const load = useCallback(() => {
    myChallenges(userId)
      .then(setList)
      .catch(() => setList([]))
  }, [userId])
  useEffect(load, [load])
  if (!list.length) return null

  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short' })
  const day = (d) => fmt.format(new Date(`${d}T12:00:00`))
  const act = async (fn, id) => {
    setBusy(id)
    try {
      await fn(userId, id)
    } finally {
      setBusy(null)
      load()
    }
  }

  return (
    <section className={styles.wrap} aria-labelledby="work-challenges">
      <h2 id="work-challenges" className={styles.title}>
        <Building2 size={18} strokeWidth={2.2} aria-hidden="true" /> {t('work.title', { org: list[0].orgName })}
      </h2>
      <ul className={styles.list}>
        {list.map((c) => {
          const state = challengeState(c)
          const done = c.progress >= c.target
          const pct = Math.min(100, Math.round((c.progress / c.target) * 100))
          return (
            <li key={c.id} className={styles.card}>
              <div className={styles.head}>
                <span className={styles.icon} aria-hidden="true">
                  <Trophy size={18} strokeWidth={2.2} />
                </span>
                <div>
                  <p className={styles.name}>{c.title}</p>
                  <p className={styles.meta}>
                    {t(`work.goal.${c.kind}`, { count: c.target })} · {t(`work.state.${state}`, { start: day(c.startsOn), end: day(c.endsOn) })}
                  </p>
                </div>
              </div>
              {c.joined ? (
                <>
                  <div
                    className={styles.bar}
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={c.target}
                    aria-valuenow={Math.min(c.progress, c.target)}
                    aria-label={c.title}
                  >
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <div className={styles.foot}>
                    <span className={styles.meta}>{done ? t('work.done') : t(`work.progress.${c.kind}`, { count: c.progress, target: c.target })}</span>
                    {!done && state !== 'ended' && (
                      <Link to={c.kind === 'checkin' ? '/check-in' : '/health-check'} className={styles.link}>
                        {t(`work.do.${c.kind}`)}
                      </Link>
                    )}
                    {state !== 'ended' && (
                      <button type="button" className={styles.leave} onClick={() => act(leaveChallenge, c.id)} disabled={busy === c.id}>
                        {t('work.leave')}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                state !== 'ended' && (
                  <div className={styles.foot}>
                    <Button size="sm" onClick={() => act(joinChallenge, c.id)} disabled={busy === c.id}>
                      {t('work.join')}
                    </Button>
                    <span className={styles.meta}>{t('work.privacy', { org: c.orgName })}</span>
                  </div>
                )
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
