import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ClipboardPlus,
  CalendarClock,
  ClipboardList,
  Clock,
  GlassWater,
  HeartPulse,
  RotateCcw,
  Target,
  Utensils,
  Video,
} from 'lucide-react'
import clsx from 'clsx'
import styles from './Home.module.css'

const ICONS = {
  urgent: AlertTriangle,
  joinAppt: Video,
  healthCheck: ClipboardPlus,
  checkin: HeartPulse,
  retake: RotateCcw,
  plan: Utensils,
  water: GlassWater,
  logMeal: Utensils,
  goalUpdate: Target,
  newPlan: ClipboardList,
  followUp: CalendarClock,
  allDone: BookOpen,
}

/** The one thing to do now. New members only ever see one step at a time. */
export default function NextStep({ step }) {
  const { t } = useTranslation('member')
  const Icon = ICONS[step.id]

  return (
    <section className={clsx(styles.next, styles[`next_${step.tone}`])} aria-labelledby="next-h">
      <span className={styles.nextIcon} aria-hidden="true">
        <Icon size={28} strokeWidth={2} />
      </span>
      <div className={styles.nextText}>
        <p className={styles.nextLabel}>{t('home.next.label')}</p>
        <h2 id="next-h" className={styles.nextTitle}>
          {t(`home.next.${step.id}.title`)}
        </h2>
        <p className={styles.nextBody}>{t(`home.next.${step.id}.body`)}</p>
      </div>
      <div className={styles.nextAction}>
        <Link to={step.to} className={styles.nextButton}>
          {t(`home.next.${step.id}.cta`)}
          <ArrowRight size={18} strokeWidth={2.2} aria-hidden="true" />
        </Link>
        {step.minutes && (
          <span className={styles.nextTime}>
            <Clock size={14} strokeWidth={2.2} aria-hidden="true" />
            {t('home.next.minutes', { count: step.minutes })}
          </span>
        )}
      </div>
    </section>
  )
}
