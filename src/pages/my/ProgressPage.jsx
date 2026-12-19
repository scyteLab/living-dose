import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ChevronRight, TrendingUp } from 'lucide-react'
import { ScoreChart, WeekDots } from '@/components/checkin/parts'
import { HubCard, HubHeader, Stat } from '@/components/member/Hub'
import styles from '@/components/member/Hub.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useCheckins from '@/hooks/useCheckins'
import useDashboard from '@/hooks/useDashboard'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useGoals from '@/hooks/useGoals'
import { goalStatus } from '@/lib/goals/goals'
import { weekDots } from '@/lib/checkin/checkins'
import { mealStreak, weekMinutes, weekWaterAverage } from '@/lib/dashboard/insights'
import { loadScoreHistory } from '@/lib/healthCheck/storage'
import { loadPlanStore } from '@/lib/mealPlan/storage'

/** My Progress: streaks, this week and the Living Score over time, in one place. */
export default function ProgressPage() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('nav.progress'))
  const { user } = useAuth()
  const dash = useDashboard(user)
  const ci = useCheckins(user.id)
  const { goals } = useGoals(user.id)
  const [scores, setScores] = useState(null)
  const [planStore] = useState(() => loadPlanStore(user.id))

  useEffect(() => {
    let alive = true
    loadScoreHistory(user.id)
      .then((s) => alive && setScores(s))
      .catch(() => alive && setScores([]))
    return () => {
      alive = false
    }
  }, [user.id])

  if (dash.loading || scores === null) return <div className={styles.loading} role="status" aria-label={t('nav.progress')} />

  const latest = scores.at(-1)
  const first = scores[0]
  const change = latest && first && scores.length > 1 ? latest.score - first.score : null
  const waterAvg = weekWaterAverage(dash.habits)

  return (
    <div className={styles.page}>
      <HubHeader icon={TrendingUp} tone="leaf" title={t('nav.progress')} intro={t('progress.intro')} />

      <dl className={styles.stats}>
        <Stat label={t('progress.checkinStreak')} value={t('progress.days', { count: ci.streak.count })} note={t('progress.best', { count: ci.streak.best })} />
        <Stat label={t('progress.mealStreak')} value={t('progress.days', { count: mealStreak(planStore) })} note={t('progress.mealNote')} />
        <Stat label={t('progress.water')} value={waterAvg == null ? '–' : waterAvg} note={t('progress.waterNote')} />
        <Stat label={t('progress.active')} value={weekMinutes(dash.habits)} note={t('progress.activeNote')} />
      </dl>

      <div className={styles.row}>
        <HubCard title={t('progress.scoreTitle')}>
          {scores.length ? (
            <>
              <ScoreChart points={scores} />
              <p className={styles.small}>
                {change == null
                  ? t('progress.scoreOne', { score: latest.score })
                  : change >= 0
                    ? t('progress.scoreUp', { count: change, score: latest.score })
                    : t('progress.scoreDown', { count: -change, score: latest.score })}
              </p>
            </>
          ) : (
            <div className={styles.empty}>
              <p className={styles.muted}>{t('progress.noScores')}</p>
              <Button to="/health-check" variant="action" size="sm">
                {t('health.startCheck')}
              </Button>
            </div>
          )}
        </HubCard>

        <HubCard title={t('progress.weekTitle')}>
          <WeekDots dots={weekDots(ci.list, ci.today)} />
          <p className={styles.small}>{ci.streak.doneToday ? t('progress.weekDone') : t('progress.weekTodo')}</p>
          <Button className={styles.selfStart} to="/check-in" variant={ci.streak.doneToday ? 'outline' : 'action'} size="sm">
            {ci.streak.doneToday ? t('progress.viewCheckin') : t('progress.doCheckin')}
          </Button>
        </HubCard>
      </div>

      <HubCard
        title={t('progress.goalsTitle')}
        action={
          <Link to="/health/goals" className={styles.cardLink}>
            {goals.length ? t('progress.goalsOpen') : t('progress.goalsAdd')}
            <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        }
      >
        {goals.length ? (
          <ul className={styles.goalMini}>
            {goals.slice(0, 4).map((g) => {
              const st = goalStatus(g, { checkins: ci.list, habits: dash.habits })
              return (
                <li key={g.id}>
                  <span className={styles.goalMiniTop}>
                    <span>{g.type === 'custom' ? g.title : t(`goals.types.${g.type}`)}</span>
                    <span className={styles.small}>{t(`goals.states.${st.state}`)}</span>
                  </span>
                  <span className={styles.goalMiniBar} aria-hidden="true">
                    <span style={{ width: `${Math.round(st.progress * 100)}%` }} />
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className={styles.muted}>{t('progress.goalsNone')}</p>
        )}
      </HubCard>
    </div>
  )
}
