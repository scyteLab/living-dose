import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  CalendarClock,
  Check,
  ClipboardList,
  Droplet,
  FileText,
  FlaskConical,
  GlassWater,
  HeartPulse,
  Pill,
  Salad,
  Scale,
  Siren,
  Target,
  Upload,
} from 'lucide-react'
import clsx from 'clsx'
import Button from '@/components/ui/Button'
import useCarePlanProgress from '@/hooks/useCarePlanProgress'
import useCheckins from '@/hooks/useCheckins'
import useGoals from '@/hooks/useGoals'
import { followUpState, goalFromSuggestion, planProgress, planTasks } from '@/lib/care/carePlan'
import { listAppointments } from '@/lib/care/appointments'
import { fromRecord } from '@/lib/calculators/calc'
import { loadGoals, saveGoals } from '@/lib/goals/goals'
import { loadLatestResult } from '@/lib/healthCheck/storage'
import { formatLocale } from '@/i18n'
import styles from './CarePlan.module.css'

const MONITOR = {
  bp: { icon: HeartPulse, to: '/check-in' },
  sugar: { icon: Droplet, to: '/check-in' },
  weight: { icon: Scale, to: '/health/goals' },
  water: { icon: GlassWater, to: '/challenges/water' },
}

function Section({ icon: Icon, tone = 'leaf', title, children }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>
        <span className={clsx(styles.sectionIcon, styles[`tint_${tone}`])} aria-hidden="true">
          <Icon size={18} strokeWidth={2} />
        </span>
        {title}
      </h3>
      {children}
    </section>
  )
}

/**
 * The member's care plan from one consultation: steps to tick off, advice,
 * medicines, tests, what to check at home, goals to add and when to get help.
 */
export default function CarePlan({ appt, professional, userId }) {
  const { t, i18n } = useTranslation('member')
  const tp = useTranslation('pro').t
  const { progress, toggleTask, markGoal, markSeen } = useCarePlanProgress(userId)
  const { goals: myGoals } = useGoals(userId)
  const ci = useCheckins(userId)
  const [me, setMe] = useState({})
  const [appointments, setAppointments] = useState([])
  const summary = appt.summary
  const ref = useRef(null)
  const { hash } = useLocation()
  const plan = summary.plan ?? {}
  const pp = planProgress(progress, appt.id)
  const tasks = planTasks(summary)
  const doneCount = tasks.filter((x) => pp.done[x.id]).length
  const locale = formatLocale(i18n.language)
  const dateText = (d) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(d))

  // Opening the plan marks it as read, so the dashboard stops pointing to it
  useEffect(() => {
    markSeen(appt.id)
  }, [appt.id, summary.writtenAt, markSeen])

  // Opened from the dashboard or My care plans: go straight to the plan
  useEffect(() => {
    if (hash === '#plan') ref.current?.scrollIntoView({ block: 'start' })
  }, [hash])

  useEffect(() => {
    let alive = true
    loadLatestResult(userId)
      .then((r) => alive && setMe(fromRecord(r)))
      .catch(() => {})
    listAppointments(userId)
      .then((l) => alive && setAppointments(l))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [userId])

  const follow = followUpState(appt, appointments)

  const goalAdded = (type) => pp.goals[type] || myGoals.some((g) => g.type === type && !g.done)
  const addGoal = (s) => {
    const bp = ci.list.find((c) => c.bp)?.bp
    const sugar = ci.list.find((c) => c.sugar != null)?.sugar
    const start = s.type === 'bp' ? { sys: bp?.systolic, dia: bp?.diastolic } : { value: s.type === 'weight' ? me.weightKg : s.type === 'sugar' ? sugar : null }
    const goal = goalFromSuggestion(s, summary, start)
    if (!goal) return false
    // Goals are saved straight to storage; the Goals page reads them when opened
    saveGoals(userId, [goal, ...loadGoals(userId)])
    markGoal(appt.id, s.type)
    return true
  }

  const goalLabel = (s) =>
    s.type === 'bp' ? t('goals.titles.bp', { sys: s.targetSys, dia: s.targetDia }) : t(`goals.titles.${s.type}`, { target: s.target, count: s.target })

  return (
    <section ref={ref} className={styles.plan} aria-labelledby="plan-h" id="plan">
      <header className={styles.head}>
        <h2 id="plan-h" className={styles.title}>
          <ClipboardList size={22} strokeWidth={2} aria-hidden="true" />
          {t('carePlan.title')}
        </h2>
        <p className={styles.from}>{tp('summaryMember.from', { name: professional.name, date: dateText(summary.writtenAt) })}</p>
      </header>

      <Section icon={FileText} title={t('carePlan.discussed')}>
        <p className={styles.body}>{summary.summary}</p>
      </Section>

      {tasks.length > 0 && (
        <Section icon={Check} title={t('carePlan.steps', { done: doneCount, count: tasks.length })}>
          <ul className={styles.tasks}>
            {tasks.map((task) => (
              <li key={task.id}>
                <label className={clsx(styles.task, pp.done[task.id] && styles.taskDone)}>
                  <input type="checkbox" checked={Boolean(pp.done[task.id])} onChange={() => toggleTask(appt.id, task.id)} />
                  <span className={styles.box} aria-hidden="true">
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span>
                    {task.kind === 'test' && <span className={styles.testTag}>{t('carePlan.test')}</span>}
                    {task.text}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {plan.tests?.length > 0 && (
            <Link to="/health/records" className={styles.inlineLink}>
              <Upload size={16} strokeWidth={2.2} aria-hidden="true" />
              {t('carePlan.uploadResults')}
            </Link>
          )}
        </Section>
      )}

      {(plan.mealFocus?.length > 0 || plan.nutrition) && (
        <Section icon={Salad} tone="ember" title={t('carePlan.nutrition')}>
          {plan.mealFocus?.length > 0 && (
            <ul className={styles.chips}>
              {plan.mealFocus.map((f) => (
                <li key={f} className={styles.chip}>
                  {t(`carePlan.focus.${f}`)}
                </li>
              ))}
            </ul>
          )}
          {plan.nutrition && <p className={styles.body}>{plan.nutrition}</p>}
          <Link to="/plan" className={styles.inlineLink}>
            {t('carePlan.openMealPlan')}
          </Link>
        </Section>
      )}

      {plan.activity && (
        <Section icon={Activity} tone="plum" title={t('carePlan.activity')}>
          <p className={styles.body}>{plan.activity}</p>
        </Section>
      )}

      {plan.medicines && (
        <Section icon={Pill} tone="sky" title={t('carePlan.medicines')}>
          <p className={styles.body}>{plan.medicines}</p>
          <p className={styles.small}>{t('carePlan.medicinesNote')}</p>
        </Section>
      )}

      {plan.monitor?.length > 0 && (
        <Section icon={FlaskConical} tone="sky" title={t('carePlan.monitor')}>
          <ul className={styles.monitor}>
            {plan.monitor.map((m) => {
              const { icon: Icon, to } = MONITOR[m]
              return (
                <li key={m}>
                  <Link to={to} className={styles.monitorItem}>
                    <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    {t(`carePlan.monitorItems.${m}`)}
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {plan.goals?.length > 0 && (
        <Section icon={Target} tone="ember" title={t('carePlan.goals')}>
          <ul className={styles.goalList}>
            {plan.goals.map((s) => {
              const added = goalAdded(s.type)
              const needsStart = (s.type === 'weight' && me.weightKg == null) || (s.type === 'sugar' && !ci.list.some((c) => c.sugar != null))
              return (
                <li key={s.type} className={styles.goalRow}>
                  <span className={styles.goalName}>{goalLabel(s)}</span>
                  {added ? (
                    <span className={styles.added}>
                      <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                      {t('carePlan.goalAdded')}
                    </span>
                  ) : needsStart ? (
                    <Link to={`/health/goals?new=${s.type}&target=${s.target}`} className={styles.goalButton}>
                      {t('carePlan.addGoal')}
                    </Link>
                  ) : (
                    <button type="button" className={styles.goalButton} onClick={() => addGoal(s)}>
                      {t('carePlan.addGoal')}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {plan.warning && (
        <div className={styles.warning} role="note">
          <Siren size={20} strokeWidth={2} aria-hidden="true" />
          <div>
            <h3 className={styles.warningTitle}>{t('carePlan.warning')}</h3>
            <p className={styles.body}>{plan.warning}</p>
            <p className={styles.small}>{t('carePlan.emergency')}</p>
          </div>
        </div>
      )}

      {follow.state !== 'none' && (
        <div className={styles.follow}>
          <p>
            <CalendarClock size={18} strokeWidth={2} aria-hidden="true" />
            {follow.state === 'booked' ? t('carePlan.followBooked') : t('carePlan.followOn', { date: dateText(follow.due) })}
          </p>
          {follow.state !== 'booked' && (
            <Button to={`/care/${professional.id}`} variant="care" size="sm">
              {tp('summaryMember.book')}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
