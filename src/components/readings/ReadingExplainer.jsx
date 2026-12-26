import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, ChevronDown, Eye, History, Lightbulb, ListChecks, MessageCircleQuestion, Phone, Stethoscope } from 'lucide-react'
import clsx from 'clsx'
import { explainReading, gaugePct } from '@/lib/readings/explain'
import { cachedHistory } from '@/lib/readings/store'
import styles from './ReadingExplainer.module.css'

const LEVEL_ICON = { healthy: CheckCircle2, watch: Eye, soon: Stethoscope, now: AlertTriangle }
const LOW = ['low', 'veryLow', 'under']
const toneOf = (band) => (LOW.includes(band.key) ? (band.level === 'now' ? 'now' : 'low') : band.level)

/** A coloured scale with a marker where this reading sits. */
export function Gauge({ gauge, kind }) {
  const { t } = useTranslation('numbers')
  const span = gauge.max - gauge.min
  const pct = gaugePct(gauge)
  const shown = gauge.bands.filter((b) => b.to > gauge.min && b.from < gauge.max)
  return (
    <div className={styles.gauge}>
      <div className={styles.gaugeHead}>
        <span>{t(gauge.label)}</span>
        <strong>
          {gauge.value} {gauge.unit}
        </strong>
      </div>
      <div className={styles.track} role="img" aria-label={t('gaugeAria', { label: t(gauge.label), value: `${gauge.value} ${gauge.unit}`.trim() })}>
        {shown.map((b) => {
          const from = Math.max(b.from, gauge.min)
          const to = Math.min(b.to, gauge.max)
          return <span key={b.key} className={clsx(styles.seg, styles[`seg_${toneOf(b)}`])} style={{ width: `${((to - from) / span) * 100}%` }} />
        })}
        <span className={styles.marker} style={{ left: `${pct}%` }} aria-hidden="true" />
      </div>
      <div className={styles.bandLabels} aria-hidden="true">
        {shown.map((b) => {
          const from = Math.max(b.from, gauge.min)
          const to = Math.min(b.to, gauge.max)
          return (
            <span key={b.key} style={{ width: `${((to - from) / span) * 100}%` }}>
              {t(`${kind}.bands.${b.key}`)}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function LevelPill({ level, size = 'md' }) {
  const { t } = useTranslation('numbers')
  const Icon = LEVEL_ICON[level]
  return (
    <span className={clsx(styles.pill, styles[`pill_${level}`], size === 'sm' && styles.pillSm)}>
      <Icon size={size === 'sm' ? 13 : 16} strokeWidth={2.4} aria-hidden="true" />
      {t(`levels.${level}.title`)}
    </span>
  )
}

/**
 * The full plain-language explanation of one reading. Pass an `explanation` from explainReading,
 * or `kind` + `input` (+ `context`) to work it out here.
 */
export default function ReadingExplainer({ explanation, kind, input, context, meta, compact = false }) {
  const { t } = useTranslation('numbers')
  const e = explanation ?? explainReading(kind, input, context)
  if (!e || e.error) return null
  const p = (x) => t(x.key, x.params)

  return (
    <article
      className={clsx(styles.card, styles[`card_${e.level}`], compact && styles.compact)}
      aria-label={t('cardAria', { kind: t(`kinds.${e.kind}.name`) })}
    >
      <header className={styles.head}>
        <div className={styles.headText}>
          <span className={styles.kind}>{t(`kinds.${e.kind}.name`)}</span>
          <p className={styles.value}>
            {e.valueText}
            {e.unit && e.kind !== 'weight' && <span className={styles.unit}>{e.unit}</span>}
          </p>
          {meta && <span className={styles.meta}>{meta}</span>}
        </div>
        <div className={styles.levelBox}>
          <LevelPill level={e.level} />
          <span className={styles.levelShort}>{t(`levels.${e.level}.short`)}</span>
        </div>
      </header>

      {e.gauges.length > 0 && (
        <div className={styles.gauges}>
          {e.gauges.map((g) => (
            <Gauge key={g.label} gauge={g} kind={e.kind} />
          ))}
        </div>
      )}

      {e.pattern && (
        <p className={styles.pattern}>
          <History size={16} strokeWidth={2.2} aria-hidden="true" />
          {p(e.pattern)}
        </p>
      )}

      <section className={styles.block}>
        <h3 className={styles.blockTitle}>
          <MessageCircleQuestion size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('sections.meaning')}
        </h3>
        {e.meaning.map((m) => (
          <p key={m.key}>{p(m)}</p>
        ))}
        <details className={styles.more}>
          <summary>
            {t(`kinds.${e.kind}.whatIsTitle`)}
            <ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
          </summary>
          <p>{p(e.explain)}</p>
        </details>
      </section>

      <section className={styles.block}>
        <h3 className={styles.blockTitle}>
          <Eye size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('sections.worry')}
        </h3>
        <p>{p(e.worry)}</p>
      </section>

      {!compact || e.level !== 'healthy' ? (
        <section className={styles.block}>
          <h3 className={styles.blockTitle}>
            <ListChecks size={18} strokeWidth={2.2} aria-hidden="true" />
            {t('sections.todo')}
          </h3>
          <ol className={styles.steps}>
            {e.todo.map((k) => (
              <li key={k}>{t(k, e.meaning[0].params)}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {e.urgent && (
        <section className={clsx(styles.urgent, e.level === 'now' && styles.urgentNow)}>
          <h3 className={styles.blockTitle}>
            <Phone size={18} strokeWidth={2.2} aria-hidden="true" />
            {t('sections.urgent')}
          </h3>
          <p>{p(e.urgent)}</p>
        </section>
      )}

      {!compact && e.tips.length > 0 && (
        <section className={styles.tips}>
          <h3 className={styles.blockTitle}>
            <Lightbulb size={18} strokeWidth={2.2} aria-hidden="true" />
            {t('sections.tips')}
          </h3>
          {e.tips.map((k) => (
            <p key={k}>{t(k)}</p>
          ))}
        </section>
      )}

      <p className={styles.disclaimer}>{t('disclaimer')}</p>
    </article>
  )
}

/**
 * A "What does this mean?" fold-out for results pages. With `userId` it compares the reading
 * with the member's earlier readings (taken before `at`).
 */
export function ExplainFold({ kind, input, context = {}, label, userId, at }) {
  const { t } = useTranslation('numbers')
  const [earlier, setEarlier] = useState([])
  useEffect(() => {
    if (!userId) return undefined
    let alive = true
    const cut = at ? new Date(at).getTime() - 60_000 : Date.now() - 60_000 // leave out this reading itself
    cachedHistory(userId)
      .then((h) => alive && setEarlier((h[kind] ?? []).filter((r) => new Date(r.at).getTime() < cut)))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [userId, kind, at])
  const e = explainReading(kind, input, { history: earlier, now: at ? new Date(at) : new Date(), ...context })
  if (!e || e.error) return null
  return (
    <details className={styles.fold}>
      <summary>
        <span className={styles.foldText}>{label ?? t(`foldLabels.${kind}`)}</span>
        <LevelPill level={e.level} size="sm" />
        <ChevronDown className={styles.foldChevron} size={18} strokeWidth={2.2} aria-hidden="true" />
      </summary>
      <ReadingExplainer explanation={e} compact />
    </details>
  )
}
