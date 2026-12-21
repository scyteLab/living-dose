import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import FamilyStrip from '@/components/family/FamilyStrip'
import SimpleHome from '@/components/simple/SimpleHome'
import SimplePrompt from '@/components/simple/SimplePrompt'
import NextConsultation from '@/components/dashboard/NextConsultation'
import { OrderCard } from '@/components/dashboard/SideCards'
import TodayMeals from '@/components/dashboard/TodayMeals'
import NextStep from '@/components/member/home/NextStep'
import Snapshot from '@/components/member/home/Snapshot'
import QuickActions from '@/components/member/home/QuickActions'
import WeekProgress from '@/components/member/home/WeekProgress'
import ForYou from '@/components/member/home/ForYou'
import styles from '@/components/member/home/Home.module.css'
import useAuth from '@/hooks/useAuth'
import useCheckins from '@/hooks/useCheckins'
import useDashboard from '@/hooks/useDashboard'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useMealPlan from '@/hooks/useMealPlan'
import { fullCheckStatus, isUrgent, weekDots } from '@/lib/checkin/checkins'
import { partOfDay, weekMinutes, weekWaterAverage } from '@/lib/dashboard/insights'
import { followUpState, isNewPlan, loadProgress, plansFrom } from '@/lib/care/carePlan'
import { loadGoals, needsUpdate } from '@/lib/goals/goals'
import { nextStep } from '@/lib/member/nextStep'
import { recommendations } from '@/lib/member/recommend'
import { useSimpleView } from '@/lib/simple/view'
import { formatLocale } from '@/i18n'

const todayIndex = () => (new Date().getDay() + 6) % 7

/**
 * My Dashboard. One page for every member, new or not, laid out as in the brief:
 * your next step, today's health snapshot, quick actions, today's plan,
 * your progress and what's recommended for you.
 */
export default function Dashboard() {
  const { t, i18n } = useTranslation('member')
  useDocumentTitle(t('home.docTitle'))
  const { user, firstName } = useAuth()
  const dash = useDashboard(user)
  const mp = useMealPlan(user)
  const ci = useCheckins(user.id)
  // The time the page opened, so everything on it agrees on "now"
  const [now] = useState(() => new Date())
  const [simple, setSimple] = useSimpleView(user?.id)
  const goals = user.user_metadata?.goals
  const recs = useMemo(() => recommendations(goals ?? [], dash.record ?? null), [goals, dash.record])

  // Simple view: six big picture buttons instead of the full dashboard
  if (simple) {
    if (dash.loading) return <div className={styles.loading} role="status" aria-label={t('home.docTitle')} />
    return <SimpleHome userId={user.id} firstName={firstName} water={dash.todayHabits.water} onFullView={() => setSimple(false)} />
  }

  if (dash.loading || mp.loading || !mp.plan) return <div className={styles.loading} role="status" aria-label={t('home.docTitle')} />

  const di = mp.weekOffset === 0 ? todayIndex() : 0
  const day = mp.plan.days[di]
  const slots = Object.keys(day.meals).filter((s) => day.meals[s])
  const meals = { done: slots.filter((s) => mp.week.eaten[`${di}.${s}`]).length, total: slots.length }
  const isNew = !dash.record

  // Care plans: one not opened yet, or a follow-up that's due (latest plan per professional)
  const plans = plansFrom(dash.appointments ?? [])
  const latestPerPro = plans.filter((a, i) => plans.findIndex((b) => b.professionalId === a.professionalId) === i)
  const planProgressAll = loadProgress(user.id)

  const step = nextStep({
    hasRecord: !isNew,
    fullCheck: fullCheckStatus(dash.record?.createdAt, now).state,
    checkin: ci.todays,
    urgent: isUrgent(ci.todays),
    nextAppt: dash.nextAppt,
    planSeen: dash.planSeen,
    water: dash.todayHabits.water,
    mealsDone: meals.done,
    newPlan: plans.find((a) => isNewPlan(a, planProgressAll)) ?? null,
    followUpDue: latestPerPro.find((a) => followUpState(a, dash.appointments, now).state === 'due') ?? null,
    goalNeedsUpdate: loadGoals(user.id).some((g) => needsUpdate(g, { checkins: ci.list, now })),
    now,
  })

  const part = partOfDay(now)
  const dateText = new Intl.DateTimeFormat(formatLocale(i18n.language), { weekday: 'long', day: 'numeric', month: 'long' }).format(now)

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <p className={styles.eyebrow}>{dateText}</p>
        <h1 className={styles.title}>{firstName ? t(`home.greeting.${part}`, { name: firstName }) : t(`home.greeting.${part}NoName`)}</h1>
        <p className={styles.status}>
          <span className={styles.statusDot} aria-hidden="true" />
          {isNew ? t('home.statusNew') : t('home.status')}
        </p>
      </header>

      <NextStep step={step} />

      <FamilyStrip userId={user.id} />

      <Snapshot record={dash.record} meals={meals} minutes={dash.todayHabits.minutes} water={dash.todayHabits.water} checkin={ci.todays} />

      <QuickActions />

      <div className={styles.row}>
        <TodayMeals day={day} dayIndex={di} eaten={mp.week.eaten} onToggle={(slot) => mp.toggleEaten(di, slot)} target={mp.targets.kcal} />
        <div className={styles.stack}>
          <NextConsultation appt={dash.nextAppt} />
          {dash.latestOrder && <OrderCard order={dash.latestOrder} />}
        </div>
      </div>

      <div className={styles.row}>
        <WeekProgress
          dots={weekDots(ci.list, ci.today)}
          streak={ci.streak}
          waterAvg={weekWaterAverage(dash.habits, now)}
          minutes={weekMinutes(dash.habits, now)}
        />
        <ForYou recs={recs} isNew={isNew} />
      </div>

      <SimplePrompt onSwitch={() => setSimple(true)} />
    </div>
  )
}
