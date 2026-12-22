import { useTranslation } from 'react-i18next'
import { Activity, Brain, Dumbbell, Footprints, GlassWater, Moon, Plus, Trophy, Watch } from 'lucide-react'
import { FeatureGrid, HubCard, HubHeader, Stat } from '@/components/member/Hub'
import styles from '@/components/member/Hub.module.css'
import WorkChallenges from '@/components/org/WorkChallenges'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useCheckins from '@/hooks/useCheckins'
import useDashboard from '@/hooks/useDashboard'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { MINUTES_GOAL, WATER_GOAL } from '@/lib/dashboard/habits'
import { weekMinutes } from '@/lib/dashboard/insights'

/** My Wellness: water, movement, sleep and mind. */
export default function WellnessHub() {
  const { t } = useTranslation('member')
  const tc = useTranslation('checkin').t
  useDocumentTitle(t('nav.wellness'))
  const { user } = useAuth()
  const dash = useDashboard(user)
  const ci = useCheckins(user.id)

  if (dash.loading) return <div className={styles.loading} role="status" aria-label={t('nav.wellness')} />

  const today = dash.todayHabits

  const tools = [
    { key: 'water', to: '/challenges/water', icon: GlassWater, tone: 'sky', label: t('wellness.tools.water.title'), body: t('wellness.tools.water.body') },
    { key: 'challenges', to: '/community', icon: Trophy, tone: 'plum', label: t('wellness.tools.challenges.title'), body: t('wellness.tools.challenges.body') },
    {
      key: 'move',
      to: '/learn/150-active-minutes',
      icon: Footprints,
      tone: 'leaf',
      label: t('wellness.tools.move.title'),
      body: t('wellness.tools.move.body'),
    },
    {
      key: 'strength',
      to: '/learn/strength-at-home',
      icon: Dumbbell,
      tone: 'leaf',
      label: t('wellness.tools.strength.title'),
      body: t('wellness.tools.strength.body'),
    },
    { key: 'sleep', to: '/learn/better-sleep', icon: Moon, tone: 'plum', label: t('wellness.tools.sleep.title'), body: t('wellness.tools.sleep.body') },
    { key: 'mind', to: '/care?s=psychologist', icon: Brain, tone: 'plum', label: t('wellness.tools.mind.title'), body: t('wellness.tools.mind.body') },
    { key: 'workouts', icon: Activity, label: t('wellness.tools.workouts.title'), body: t('wellness.tools.workouts.body'), soon: true },
    { key: 'wearables', icon: Watch, label: t('wellness.tools.wearables.title'), body: t('wellness.tools.wearables.body'), soon: true },
  ]

  return (
    <div className={styles.page}>
      <HubHeader icon={Activity} tone="plum" title={t('nav.wellness')} intro={t('wellness.intro')} />

      <WorkChallenges userId={user.id} />

      <div className={styles.row}>
        <HubCard title={t('wellness.todayTitle')}>
          <dl className={styles.stats3}>
            <Stat label={t('wellness.water')} value={`${today.water}/${WATER_GOAL}`} note={t('wellness.glasses')} />
            <Stat label={t('wellness.active')} value={`${today.minutes}/${MINUTES_GOAL}`} note={t('wellness.minutes')} />
            <Stat label={t('wellness.sleep')} value={ci.todays?.sleep ? tc(`sleepOptions.${ci.todays.sleep}`) : '–'} note={t('wellness.lastNight')} />
          </dl>
          <Button className={styles.selfStart} to="/challenges/water" variant="outline" size="sm">
            <GlassWater size={16} strokeWidth={2} aria-hidden="true" />
            {t('wellness.addWater')}
          </Button>
        </HubCard>

        <HubCard title={t('wellness.moveTitle')}>
          <p className={styles.muted}>{t('wellness.moveBody', { goal: MINUTES_GOAL, week: weekMinutes(dash.habits) })}</p>
          <div className={styles.buttons}>
            {[10, 20, 30].map((m) => (
              <button key={m} type="button" className={styles.chip} onClick={() => dash.addMinutes(m)}>
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                {t('wellness.addMinutes', { count: m })}
              </button>
            ))}
          </div>
          <p className={styles.small} aria-live="polite">
            {t('wellness.todayMinutes', { count: today.minutes })}
          </p>
        </HubCard>
      </div>

      <FeatureGrid title={t('wellness.toolsTitle')} items={tools} />
    </div>
  )
}
