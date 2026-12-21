import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarClock, ChevronRight, ClipboardList } from 'lucide-react'
import Avatar from '@/components/care/Avatar'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import tools from '@/components/member/Tools.module.css'
import styles from '@/components/care/CarePlan.module.css'
import Button from '@/components/ui/Button'
import { PROFESSIONALS_BY_ID } from '@/data/professionals'
import useAuth from '@/hooks/useAuth'
import useCarePlanProgress from '@/hooks/useCarePlanProgress'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { listAppointments } from '@/lib/care/appointments'
import { followUpState, isNewPlan, planProgress, planTasks, plansFrom } from '@/lib/care/carePlan'
import { formatLocale } from '@/i18n'

/** My care plans: every plan from a consultation, newest first. */
export default function CarePlansPage() {
  const { t, i18n } = useTranslation('member')
  const tc = useTranslation('care').t
  useDocumentTitle(t('carePlan.listTitle'))
  const { user } = useAuth()
  const { progress } = useCarePlanProgress(user.id)
  const [list, setList] = useState(null)

  useEffect(() => {
    let alive = true
    listAppointments(user.id)
      .then((l) => alive && setList(l))
      .catch(() => alive && setList([]))
    return () => {
      alive = false
    }
  }, [user.id])

  if (list === null) return <div className={hub.loading} role="status" aria-label={t('carePlan.listTitle')} />

  const plans = plansFrom(list)
  const dateText = (d) => new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d))

  return (
    <div className={hub.page}>
      <HubHeader icon={ClipboardList} tone="leaf" title={t('carePlan.listTitle')} intro={t('carePlan.listIntro')} />

      {plans.length === 0 ? (
        <section className={tools.emptyGoals}>
          <h2 className={tools.calcTitle}>{t('carePlan.noneTitle')}</h2>
          <p className={hub.muted}>{t('carePlan.noneBody')}</p>
          <div>
            <Button to="/care" variant="care">
              {t('carePlan.findExpert')}
            </Button>
          </div>
        </section>
      ) : (
        <ul className={tools.goals}>
          {plans.map((a) => {
            const p = PROFESSIONALS_BY_ID[a.professionalId]
            const tasks = planTasks(a.summary)
            const pp = planProgress(progress, a.id)
            const done = tasks.filter((x) => pp.done[x.id]).length
            const follow = followUpState(a, list)
            return (
              <li key={a.id}>
                <Link to={`/care/appointments/${a.id}#plan`} className={tools.goal} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className={tools.goalHead}>
                    {p && <Avatar professional={p} size="sm" />}
                    <div className={tools.goalText}>
                      <h3 className={tools.goalTitle}>{p ? t('carePlan.fromName', { name: p.name }) : t('carePlan.title')}</h3>
                      <p className={hub.small}>
                        {p ? tc(`specialtyOne.${p.specialty}`) : ''} · {dateText(a.summary.writtenAt)}
                      </p>
                    </div>
                    {isNewPlan(a, progress) ? (
                      <span className={`${tools.pill} ${tools.pill_leaf}`}>{t('carePlan.new')}</span>
                    ) : (
                      <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
                    )}
                  </div>
                  {tasks.length > 0 && (
                    <>
                      <div className={tools.bar} aria-hidden="true">
                        <span className={tools.fill_leaf} style={{ width: `${(done / tasks.length) * 100}%` }} />
                      </div>
                      <p className={hub.small}>{t('carePlan.stepsDone', { done, count: tasks.length })}</p>
                    </>
                  )}
                  {follow.state === 'due' || follow.state === 'later' ? (
                    <p className={`${hub.small} ${styles.from}`}>
                      <CalendarClock size={14} strokeWidth={2.2} aria-hidden="true" style={{ verticalAlign: '-2px' }} />{' '}
                      {t('carePlan.followOn', { date: dateText(follow.due) })}
                    </p>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
