import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Activity, GlassWater, Gauge, Moon, Utensils } from 'lucide-react'
import clsx from 'clsx'
import { BAND_COLOUR } from '@/lib/healthCheck/display'
import { MINUTES_GOAL, WATER_GOAL } from '@/lib/dashboard/habits'
import styles from './Home.module.css'

function Tile({ to, icon: Icon, tone, label, value, unit, note, progress }) {
  return (
    <Link to={to} className={styles.tile}>
      <span className={styles.tileHead}>
        <span className={clsx(styles.tileIcon, styles[`tint_${tone}`])} aria-hidden="true">
          <Icon size={18} strokeWidth={2} />
        </span>
        <span className={styles.tileLabel}>{label}</span>
      </span>
      <span className={styles.tileValue}>
        {value}
        {unit && <span className={styles.tileUnit}> {unit}</span>}
      </span>
      {progress != null ? (
        <span className={styles.tileBar} aria-hidden="true">
          <span className={styles[`fill_${tone}`]} style={{ width: `${Math.min(100, Math.max(progress > 0 ? 4 : 0, progress))}%` }} />
        </span>
      ) : null}
      <span className={styles.tileNote}>{note}</span>
    </Link>
  )
}

/** "Today's health snapshot": wellness score, meals, activity, water and sleep. */
export default function Snapshot({ record, meals, minutes, water, checkin }) {
  const { t } = useTranslation('member')
  const th = useTranslation('healthCheck').t
  const tc = useTranslation('checkin').t
  const band = record?.results?.band

  return (
    <section aria-labelledby="snap-h">
      <h2 id="snap-h" className={styles.sectionTitle}>
        {t('home.snapshot.title')}
      </h2>
      <div className={styles.tiles}>
        <Tile
          to={record ? '/health' : '/health-check'}
          icon={Gauge}
          tone="leaf"
          label={t('home.snapshot.score')}
          value={record ? record.results.score : '–'}
          unit={record ? '/100' : null}
          progress={record ? record.results.score : 0}
          note={
            record ? (
              <span className={styles.band}>
                <span className={styles.bandDot} style={{ background: BAND_COLOUR[band] }} aria-hidden="true" />
                {th(`results.bands.${band}`)}
              </span>
            ) : (
              t('home.snapshot.scoreNone')
            )
          }
        />
        <Tile
          to="/plan"
          icon={Utensils}
          tone="ember"
          label={t('home.snapshot.nutrition')}
          value={meals.total ? `${meals.done}/${meals.total}` : '–'}
          unit={t('home.snapshot.mealsUnit')}
          progress={meals.total ? (meals.done / meals.total) * 100 : 0}
          note={t('home.snapshot.mealsNote')}
        />
        <Tile
          to="/wellness"
          icon={Activity}
          tone="plum"
          label={t('home.snapshot.activity')}
          value={minutes}
          unit={t('home.snapshot.minUnit')}
          progress={(minutes / MINUTES_GOAL) * 100}
          note={t('home.snapshot.activityNote', { goal: MINUTES_GOAL })}
        />
        <Tile
          to="/challenges/water"
          icon={GlassWater}
          tone="sky"
          label={t('home.snapshot.water')}
          value={`${water}/${WATER_GOAL}`}
          unit={t('home.snapshot.glassUnit')}
          progress={(water / WATER_GOAL) * 100}
          note={t('home.snapshot.waterNote')}
        />
        <Tile
          to="/check-in"
          icon={Moon}
          tone="leaf"
          label={t('home.snapshot.sleep')}
          value={checkin?.sleep ? tc(`sleepOptions.${checkin.sleep}`) : '–'}
          note={checkin?.sleep ? t('home.snapshot.sleepNote') : t('home.snapshot.sleepNone')}
        />
      </div>
    </section>
  )
}
