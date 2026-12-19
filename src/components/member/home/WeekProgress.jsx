import { useTranslation } from 'react-i18next'
import { Flame } from 'lucide-react'
import CardHead from '@/components/dashboard/CardHead'
import { WeekDots } from '@/components/checkin/parts'
import styles from './Home.module.css'

/** "Your progress": this week's check-ins, streak, water and activity. */
export default function WeekProgress({ dots, streak, waterAvg, minutes }) {
  const { t } = useTranslation('member')
  return (
    <section className={styles.card} aria-labelledby="week-h">
      <CardHead id="week-h" title={t('home.week.title')} link={t('home.week.open')} to="/progress" />
      <div className={styles.weekStreak}>
        <span className={styles.flame} aria-hidden="true">
          <Flame size={20} strokeWidth={2.4} />
        </span>
        <p>
          {streak.count > 0 ? (
            <>
              <strong>{t('home.week.streak', { count: streak.count })}</strong>
              <span className={styles.muted}> · {t('home.week.best', { count: streak.best })}</span>
            </>
          ) : (
            <strong>{t('home.week.streakStart')}</strong>
          )}
        </p>
      </div>
      <p className={styles.smallLabel}>{t('home.week.checkins')}</p>
      <WeekDots dots={dots} />
      <dl className={styles.weekStats}>
        <div>
          <dt>{t('home.week.water')}</dt>
          <dd>{waterAvg == null ? '–' : t('home.week.waterValue', { count: waterAvg })}</dd>
        </div>
        <div>
          <dt>{t('home.week.active')}</dt>
          <dd>{t('home.week.activeValue', { count: minutes })}</dd>
        </div>
      </dl>
    </section>
  )
}
