import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Calculator,
  Gauge,
  Stethoscope,
  ChevronRight,
  ClipboardList,
  ClipboardPlus,
  FileHeart,
  Flame,
  HeartHandshake,
  HeartPulse,
  Target,
  Upload,
} from 'lucide-react'
import { FeatureGrid, HubCard, HubHeader, Stat } from '@/components/member/Hub'
import styles from '@/components/member/Hub.module.css'
import ScoreRing from '@/components/ui/ScoreRing'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useCheckins from '@/hooks/useCheckins'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useGoals from '@/hooks/useGoals'
import { fullCheckStatus } from '@/lib/checkin/checkins'
import { BAND_COLOUR } from '@/lib/healthCheck/display'
import { loadLatestResult } from '@/lib/healthCheck/storage'
import { formatLocale } from '@/i18n'

/** My Health: Living Score, latest readings, assessments and health tools. */
export default function HealthHub() {
  const { t, i18n } = useTranslation('member')
  const th = useTranslation('healthCheck').t
  const tc = useTranslation('checkin').t
  useDocumentTitle(t('nav.health'))
  const { user } = useAuth()
  const ci = useCheckins(user.id)
  const { goals } = useGoals(user.id)
  const [record, setRecord] = useState(undefined)

  useEffect(() => {
    let alive = true
    loadLatestResult(user.id)
      .then((r) => alive && setRecord(r ?? null))
      .catch(() => alive && setRecord(null))
    return () => {
      alive = false
    }
  }, [user.id])

  if (record === undefined) return <div className={styles.loading} role="status" aria-label={t('nav.health')} />

  const locale = formatLocale(i18n.language)
  const dateOf = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(iso))
  const due = fullCheckStatus(record?.createdAt)
  const latestBp = ci.list.find((c) => c.bp)
  const latestSugar = ci.list.find((c) => c.sugar != null)

  const tools = [
    {
      key: 'check',
      to: '/health-check',
      icon: ClipboardPlus,
      tone: 'ember',
      label: t('health.tools.check.title'),
      body: record ? t('health.tools.check.again') : t('health.tools.check.body'),
      badge: !record ? t('health.startHere') : due.state === 'due' ? t('health.due') : null,
    },
    { key: 'checkin', to: '/check-in', icon: HeartPulse, tone: 'leaf', label: t('health.tools.checkin.title'), body: t('health.tools.checkin.body') },
    ...(record
      ? [
          {
            key: 'results',
            to: '/health-check/results',
            icon: ClipboardList,
            tone: 'sky',
            label: t('health.tools.results.title'),
            body: t('health.tools.results.body'),
          },
        ]
      : []),
    {
      key: 'numbers',
      to: '/health/numbers',
      icon: Gauge,
      tone: 'leaf',
      label: t('health.tools.numbers.title'),
      body: t('health.tools.numbers.body'),
    },
    {
      key: 'calculators',
      to: '/health/calculators',
      icon: Calculator,
      tone: 'sky',
      label: t('health.tools.calculators.title'),
      body: t('health.tools.calculators.body'),
    },
    {
      key: 'goals',
      to: '/health/goals',
      icon: Target,
      tone: 'ember',
      label: t('health.tools.goals.title'),
      body: t('health.tools.goals.body'),
      badge: goals.length ? t('health.goalsCount', { count: goals.length }) : null,
    },
    { key: 'family', to: '/family', icon: HeartHandshake, tone: 'sky', label: t('health.tools.family.title'), body: t('health.tools.family.body') },
    {
      key: 'screenings',
      to: '/health/screenings',
      icon: Stethoscope,
      tone: 'sky',
      label: t('health.tools.screenings.title'),
      body: t('health.tools.screenings.body'),
    },
    { key: 'records', to: '/health/records', icon: Upload, tone: 'sky', label: t('health.tools.records.title'), body: t('health.tools.records.body') },
  ]

  return (
    <div className={styles.page}>
      <HubHeader icon={HeartPulse} tone="sky" title={t('nav.health')} intro={t('health.intro')} />

      <div className={styles.row}>
        <HubCard
          title={t('health.scoreTitle')}
          action={
            record && (
              <Link to="/health-check/results" className={styles.cardLink}>
                {t('health.seeResults')}
                <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
              </Link>
            )
          }
        >
          {record ? (
            <div className={styles.scoreRow}>
              <ScoreRing value={record.results.score} size={112} stroke={10} />
              <div className={styles.scoreText}>
                <p>
                  <strong style={{ borderBottom: `3px solid ${BAND_COLOUR[record.results.band]}` }}>{th(`results.bands.${record.results.band}`)}</strong>
                </p>
                <p className={styles.small}>{t('health.lastCheck', { date: dateOf(record.createdAt) })}</p>
                <p className={styles.small}>{due.state === 'due' ? t('health.dueNow') : t('health.dueIn', { count: due.dueIn })}</p>
              </div>
            </div>
          ) : (
            <div className={styles.empty}>
              <p className={styles.muted}>{t('health.noScore')}</p>
              <Button to="/health-check" variant="action">
                {t('health.startCheck')}
              </Button>
            </div>
          )}
        </HubCard>

        <HubCard
          title={t('health.readingsTitle')}
          action={
            <Link to="/check-in" className={styles.cardLink}>
              {t('health.addReading')}
              <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
            </Link>
          }
        >
          <dl className={styles.stats3}>
            <Stat
              label={t('health.bp')}
              value={latestBp ? `${latestBp.bp.systolic}/${latestBp.bp.diastolic}` : '–'}
              note={latestBp ? dateOf(latestBp.date) : t('health.notYet')}
            />
            <Stat
              label={t('health.sugar')}
              value={latestSugar ? `${latestSugar.sugar}` : '–'}
              note={latestSugar ? `mg/dL ${tc(`sugarType.${latestSugar.sugarType ?? 'random'}.short`)} · ${dateOf(latestSugar.date)}` : t('health.notYet')}
            />
            <Stat
              label={t('health.feeling')}
              value={ci.todays?.feeling ? tc(`feelings.${ci.todays.feeling}`) : '–'}
              note={
                <>
                  <Flame size={12} strokeWidth={2.4} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px' }} />{' '}
                  {t('health.streak', { count: ci.streak.count })}
                </>
              }
            />
          </dl>
          <p className={styles.small}>{t('health.readingsNote')}</p>
        </HubCard>
      </div>

      <FeatureGrid title={t('health.toolsTitle')} items={tools} />

      <p className={styles.notice}>
        <FileHeart size={18} strokeWidth={2} aria-hidden="true" />
        {t('health.disclaimer')}
      </p>
    </div>
  )
}
