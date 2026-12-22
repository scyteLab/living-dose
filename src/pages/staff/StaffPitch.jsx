import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, HeartPulse, Printer, ShoppingBasket, Sparkles, Stethoscope, UsersRound } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Pitch.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { formatPrice } from '@/lib/shop/money'
import { derive, loadPitch, pitchText } from '@/lib/staff/pitch'

const METRICS = ['members', 'orders', 'sales', 'consultations']
const naira = (n) => formatPrice(n)
const short = (n) => (n >= 1_000_000 ? `₦${(n / 1_000_000).toFixed(1)}m` : n >= 10_000 ? `₦${Math.round(n / 1000)}k` : formatPrice(n))

function Tiles({ items }) {
  return (
    <ul className={own.tiles}>
      {items
        .filter((x) => x.value !== null && x.value !== undefined)
        .map(({ label, value, hint }) => (
          <li key={label} className={own.tile}>
            <span className={own.value}>{value}</span>
            <span className={own.label}>{label}</span>
            {hint && <span className={own.hint}>{hint}</span>}
          </li>
        ))}
    </ul>
  )
}

function Section({ icon: Icon, title, children }) {
  return (
    <section className={own.section}>
      <h2 className={own.sectionTitle}>
        <Icon size={20} strokeWidth={2.2} aria-hidden="true" /> {title}
      </h2>
      {children}
    </section>
  )
}

function Trend({ months, lang }) {
  const { t } = useTranslation('staff')
  const available = METRICS.filter((m) => months.some((x) => x[m] !== null))
  const [metric, setMetric] = useState(available[0])
  const monthFmt = new Intl.DateTimeFormat(formatLocale(lang), { month: 'short' })
  const values = months.map((x) => x[metric] ?? 0)
  const max = Math.max(1, ...values)
  const show = (v) => (metric === 'sales' ? short(v) : v)
  return (
    <div className={styles.panel}>
      <div className={styles.filters} role="group" aria-label={t('pitch.trend')}>
        {available.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={metric === m}
            className={clsx(styles.filter, metric === m && styles.filterOn)}
            onClick={() => setMetric(m)}
          >
            {t(`pitch.metrics.${m}`)}
          </button>
        ))}
      </div>
      <ol className={own.chart} aria-label={t('pitch.trendLabel', { metric: t(`pitch.metrics.${metric}`) })}>
        {months.map((x, i) => {
          const [y, m] = x.month.split('-').map(Number)
          return (
            <li key={x.month} className={clsx(own.col, i === months.length - 1 && own.colNow)}>
              <span className={own.colValue}>{show(values[i])}</span>
              <span className={own.colTrack} aria-hidden="true">
                <span className={own.colBar} style={{ height: `${(values[i] / max) * 100}%` }} />
              </span>
              <span className={own.colMonth}>{monthFmt.format(new Date(y, m - 1, 1))}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Staff → Pitch numbers: one screen of real totals to show investors and partners. */
export default function StaffPitch() {
  const { t, i18n } = useTranslation('staff')
  const ta = useTranslation('auth').t
  useDocumentTitle(t('pitch.title'))
  const { data: p, error } = useStaffData(loadPitch)
  const [copied, setCopied] = useState(false)

  if (error) return <p className={styles.empty}>{t('loadError')}</p>
  if (!p) return <div className={styles.loading} role="status" />

  const d = derive(p)
  const date = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(p.asOf))
  const rate = (v) => (v === null ? null : t('pitch.rate', { pct: v }))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pitchText(p, naira, date))
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }
  const goalMax = Math.max(1, ...p.goals.map((g) => g.count))

  return (
    <div className={styles.page}>
      <div className={own.head}>
        <div>
          <h1 className={styles.title}>{t('pitch.title')}</h1>
          <p className={styles.muted}>{t('pitch.asOf', { date })}</p>
        </div>
        <div className={own.tools}>
          <Button size="sm" variant="outline" onClick={copy}>
            {copied ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={16} strokeWidth={2.2} aria-hidden="true" />}
            {copied ? t('pitch.copied') : t('pitch.copy')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer size={16} strokeWidth={2.2} aria-hidden="true" /> {t('pitch.print')}
          </Button>
        </div>
      </div>

      {!p.members && <p className={styles.viewOnly}>{t('pitch.demoNote')}</p>}

      {p.members && (
        <Section icon={UsersRound} title={t('pitch.members')}>
          <Tiles
            items={[
              { label: t('pitch.membersTotal'), value: p.members.total, hint: rate(d.onboardedRate) && t('pitch.onboarded', { pct: d.onboardedRate }) },
              { label: t('pitch.new30'), value: p.members.new30 },
              { label: t('pitch.active30'), value: p.members.active30, hint: rate(d.activeRate) && t('pitch.ofMembers', { pct: d.activeRate }) },
              { label: t('pitch.families'), value: p.members.families },
            ]}
          />
        </Section>
      )}

      <Section icon={ShoppingBasket} title={t('pitch.shop')}>
        <Tiles
          items={[
            { label: t('pitch.sales'), value: naira(p.shop.sales), hint: t('pitch.salesHint') },
            { label: t('pitch.orders'), value: p.shop.orders, hint: t('pitch.deliveredCount', { count: p.shop.delivered }) },
            { label: t('pitch.averageOrder'), value: d.averageOrder === null ? '–' : naira(d.averageOrder) },
            {
              label: t('pitch.repeat'),
              value: d.repeatRate === null ? '–' : `${d.repeatRate}%`,
              hint: t('pitch.repeatHint', { repeat: p.shop.repeatBuyers, buyers: p.shop.buyers }),
            },
            { label: t('pitch.paidOnline'), value: p.shop.paidOnline },
          ]}
        />
      </Section>

      <Section icon={Stethoscope} title={t('pitch.care')}>
        <Tiles
          items={[
            { label: t('pitch.booked'), value: p.care.booked },
            { label: t('pitch.completed'), value: p.care.completed, hint: rate(d.completionRate) && t('pitch.ofBooked', { pct: d.completionRate }) },
            { label: t('pitch.fees'), value: naira(p.care.fees), hint: t('pitch.feesHint') },
            { label: t('pitch.professionals'), value: p.care.professionals },
          ]}
        />
      </Section>

      {p.engagement && (
        <Section icon={HeartPulse} title={t('pitch.engagement')}>
          <Tiles
            items={[
              { label: t('pitch.healthChecks'), value: p.engagement.healthChecks },
              { label: t('pitch.checkins'), value: p.engagement.checkins, hint: t('pitch.checkins30', { count: p.engagement.checkins30 }) },
              { label: t('pitch.posts'), value: p.engagement.communityPosts },
              { label: t('pitch.organisations'), value: p.engagement.organisations },
            ]}
          />
        </Section>
      )}

      <Section icon={Sparkles} title={t('pitch.trend')}>
        <Trend months={p.months} lang={i18n.language} />
      </Section>

      {p.goals.length > 0 && (
        <Section icon={UsersRound} title={t('pitch.goals')}>
          <ul className={clsx(styles.panel, styles.bars)}>
            {p.goals.map((g) => (
              <li key={g.goal}>
                <span className={styles.barLabel}>{ta(`about.goals.${g.goal}`, { defaultValue: g.goal })}</span>
                <span className={styles.barTrack} aria-hidden="true">
                  <span style={{ width: `${(g.count / goalMax) * 100}%` }} />
                </span>
                <span className={styles.barValue}>{g.count}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <p className={own.note}>{t('pitch.note')}</p>
    </div>
  )
}
