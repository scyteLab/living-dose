import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Gauge as GaugeIcon, Save, Sparkles, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import tools from '@/components/member/Tools.module.css'
import Button from '@/components/ui/Button'
import ReadingExplainer, { LevelPill } from '@/components/readings/ReadingExplainer'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useGoals from '@/hooks/useGoals'
import { loadLatestResult } from '@/lib/healthCheck/storage'
import { explainReading, KINDS, RED_FLAGS, SUGAR_CONTEXTS } from '@/lib/readings/explain'
import { deleteReading, explainItem, readingHistory, saveReading } from '@/lib/readings/store'
import { formatLocale } from '@/i18n'
import styles from './NumbersPage.module.css'

const FIELDS = {
  bp: [
    ['systolic', 'mmHg'],
    ['diastolic', 'mmHg'],
  ],
  sugar: [['sugar', null]],
  bmi: [
    ['weightKg', 'kg'],
    ['heightCm', 'cm'],
  ],
  waist: [
    ['waistCm', 'cm'],
    ['heightCm', 'cm'],
  ],
  weight: [['weightKg', 'kg']],
  pulse: [['pulse', 'bpm']],
}
const ASKS_SYMPTOMS = ['bp', 'sugar', 'pulse']
const today = () => new Date().toISOString().slice(0, 10)
const valueOf = (kind, item) =>
  ({
    bp: `${item.systolic}/${item.diastolic}`,
    sugar: `${item.mgdl} mg/dL`,
    bmi: `${item.bmi}`,
    waist: `${item.waistCm} cm`,
    weight: `${item.weightKg} kg`,
    pulse: `${item.pulse} bpm`,
  })[kind]

/** "Understand my numbers": enter any reading, get a calm explanation, keep a record over time. */
export default function NumbersPage() {
  const { t, i18n } = useTranslation('numbers')
  useDocumentTitle(t('title'))
  const { user } = useAuth()
  const { goals } = useGoals(user.id)
  const [params, setParams] = useSearchParams()
  const kind = KINDS.includes(params.get('kind')) ? params.get('kind') : 'bp'
  const formId = useId()

  const [history, setHistory] = useState(null)
  const [profile, setProfile] = useState({})
  const [forms, setForms] = useState({ sugar: { unit: 'mgdl', context: 'random' } })
  const [symptoms, setSymptoms] = useState([])
  const [date, setDate] = useState(today)
  const [shown, setShown] = useState(null) // { explanation, meta, unsaved?: { input, takenAt } }
  const [status, setStatus] = useState(null)
  const resultRef = useRef(null)
  useEffect(() => {
    if (shown?.explanation) resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [shown?.explanation])

  const locale = formatLocale(i18n.language)
  const dateOf = useCallback((iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)), [locale])

  const refresh = useCallback(() => readingHistory(user.id).then(setHistory), [user.id])
  useEffect(() => {
    refresh()
    loadLatestResult(user.id)
      .then((r) => {
        if (!r) return
        const about = r.answers?.about ?? {}
        const m = r.results?.measures ?? {}
        setProfile({ sex: about.sex ?? null, age: about.age ? Number(about.age) : null, pregnant: m.pregnant === true })
        // Height rarely changes: fill it in from the last health check
        if (m.heightCm) setForms((f) => ({ ...f, bmi: { heightCm: m.heightCm, ...f.bmi }, waist: { heightCm: m.heightCm, ...f.waist } }))
      })
      .catch(() => {})
  }, [user.id, refresh])

  const fullProfile = useMemo(() => ({ ...profile, goal: goals.some((g) => g.type === 'weight' && !g.done) ? 'weight' : null }), [profile, goals])
  const form = forms[kind] ?? {}
  const setField = (name, value) => {
    setForms((f) => ({ ...f, [kind]: { ...f[kind], [name]: value } }))
    setStatus(null)
  }
  const pick = (k) => {
    setParams(k === 'bp' ? {} : { kind: k }, { replace: true })
    setShown(null)
    setStatus(null)
    setSymptoms([])
  }

  const takenAt = date === today() ? new Date().toISOString() : `${date}T12:00:00.000Z`
  const list = history?.[kind] ?? []

  function explainNow(ev) {
    ev.preventDefault()
    const input = { ...form, sex: form.sex ?? fullProfile.sex }
    const earlier = list.filter((r) => String(r.at) < takenAt)
    const e = explainReading(kind, input, {
      history: earlier,
      symptoms: ASKS_SYMPTOMS.includes(kind) ? symptoms : [],
      profile: fullProfile,
      now: new Date(takenAt),
    })
    if (e.error) {
      setStatus({ error: e.error })
      setShown(null)
      return
    }
    setStatus(null)
    setShown({ explanation: e, meta: dateOf(takenAt), unsaved: { input, takenAt } })
  }

  async function save() {
    try {
      await saveReading(user.id, kind, shown.unsaved.input, ASKS_SYMPTOMS.includes(kind) ? symptoms : [], shown.unsaved.takenAt)
      setShown((s) => ({ ...s, unsaved: null }))
      setStatus({ saved: true })
      refresh()
    } catch (err) {
      setStatus({ error: err.kind === 'save' ? 'save' : err.kind })
    }
  }

  async function remove(item) {
    if (!window.confirm(t('history.confirmDelete'))) return
    await deleteReading(user.id, item.id)
    setShown(null)
    refresh()
  }

  const explainAt = (k, i) => explainItem(k, history[k], i, fullProfile, explainReading)
  const latest = history ? KINDS.filter((k) => history[k].length).map((k) => ({ kind: k, item: history[k][0], e: explainAt(k, 0) })) : []

  return (
    <div className={styles.page}>
      <HubHeader icon={GaugeIcon} tone="leaf" title={t('title')} intro={t('intro')} />

      {latest.length > 0 && (
        <section aria-labelledby="latest-h">
          <h2 id="latest-h" className={styles.h2}>
            {t('latest.title')}
          </h2>
          <ul className={styles.latest}>
            {latest.map(({ kind: k, item, e }) =>
              e.error ? null : (
                <li key={k}>
                  <button
                    type="button"
                    className={styles.latestCard}
                    onClick={() => {
                      pick(k)
                      setShown({ explanation: e, meta: `${dateOf(item.at)} · ${t(`sources.${item.source}`)}` })
                    }}
                  >
                    <span className={styles.latestKind}>{t(`kinds.${k}.name`)}</span>
                    <strong className={styles.latestValue}>{valueOf(k, item)}</strong>
                    <LevelPill level={e.level} size="sm" />
                    <span className={styles.latestDate}>{dateOf(item.at)}</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      <section className={styles.entry} aria-labelledby="entry-h">
        <h2 id="entry-h" className={styles.h2}>
          {t('entry.title')}
        </h2>
        <div className={tools.tabs} role="group" aria-label={t('entry.pick')}>
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className={clsx(tools.tab, kind === k && tools.tabOn)} onClick={() => pick(k)}>
              {t(`kinds.${k}.name`)}
            </button>
          ))}
        </div>

        <form className={styles.form} onSubmit={explainNow} noValidate>
          <p className={styles.help}>{t(`kinds.${kind}.help`)}</p>
          <div className={tools.fields}>
            {FIELDS[kind].map(([name, unit]) => (
              <div className={tools.field} key={name}>
                <label htmlFor={`${formId}-${name}`} className={tools.fieldLabel}>
                  {t(`fields.${name}`)}
                  {kind === 'waist' && name === 'heightCm' && <span className={styles.optional}> {t('fields.optional')}</span>}
                </label>
                <div className={tools.numberWrap}>
                  <input
                    id={`${formId}-${name}`}
                    type="number"
                    inputMode="decimal"
                    step={name === 'sugar' && form.unit === 'mmol' ? 0.1 : name.endsWith('Kg') ? 0.1 : 1}
                    min="0"
                    className={tools.number}
                    value={form[name] ?? ''}
                    onChange={(e) => setField(name, e.target.value)}
                  />
                  <span className={tools.unit}>{unit ?? (form.unit === 'mmol' ? 'mmol/L' : 'mg/dL')}</span>
                </div>
              </div>
            ))}

            {kind === 'sugar' && (
              <>
                <Choices
                  legend={t('fields.unit')}
                  value={form.unit}
                  options={['mgdl', 'mmol']}
                  label={(o) => t(`units.${o}`)}
                  onChange={(v) => setField('unit', v)}
                />
                <Choices
                  legend={t('fields.context')}
                  value={form.context}
                  options={SUGAR_CONTEXTS}
                  label={(o) => t(`sugar.contexts.${o}`)}
                  onChange={(v) => setField('context', v)}
                />
              </>
            )}
            {kind === 'waist' && !form.heightCm && (
              <Choices
                legend={t('fields.sex')}
                value={form.sex ?? fullProfile.sex}
                options={['female', 'male']}
                label={(o) => t(`sex.${o}`)}
                onChange={(v) => setField('sex', v)}
              />
            )}

            <div className={tools.field}>
              <label htmlFor={`${formId}-date`} className={tools.fieldLabel}>
                {t('fields.date')}
              </label>
              <input id={`${formId}-date`} type="date" max={today()} className={tools.text} value={date} onChange={(e) => setDate(e.target.value || today())} />
            </div>

            {ASKS_SYMPTOMS.includes(kind) && (
              <fieldset className={tools.field}>
                <legend className={tools.fieldLabel}>{t('symptoms.question')}</legend>
                <p className={styles.help}>{t('symptoms.help')}</p>
                <div className={tools.choices}>
                  {RED_FLAGS.map((s) => {
                    const on = symptoms.includes(s)
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={on}
                        className={clsx(tools.choice, on && tools.choiceOn)}
                        onClick={() => setSymptoms((list) => (on ? list.filter((x) => x !== s) : [...list, s]))}
                      >
                        {t(`symptoms.${s}`)}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )}
          </div>

          {status?.error && (
            <p className={styles.error} role="alert">
              {t(`errors.${status.error}`)}
            </p>
          )}
          <div className={styles.actions}>
            <Button type="submit" variant="action">
              <Sparkles size={18} strokeWidth={2.2} aria-hidden="true" />
              {t('entry.explain')}
            </Button>
          </div>
        </form>
      </section>

      {shown && (
        <section ref={resultRef} className={styles.result} aria-live="polite" aria-label={t('result.title')}>
          <ReadingExplainer explanation={shown.explanation} meta={shown.meta} />
          {shown.unsaved ? (
            <div className={styles.saveRow}>
              <Button type="button" variant="primary" onClick={save}>
                <Save size={18} strokeWidth={2.2} aria-hidden="true" />
                {t('result.save')}
              </Button>
              <span className={styles.help}>{t('result.saveHelp')}</span>
            </div>
          ) : (
            status?.saved && (
              <p className={styles.saved} role="status">
                {t('result.saved')}
              </p>
            )
          )}
        </section>
      )}

      <section aria-labelledby="history-h">
        <h2 id="history-h" className={styles.h2}>
          {t('history.title', { kind: t(`kinds.${kind}.name`).toLowerCase() })}
        </h2>
        {history === null ? (
          <div className={styles.loading} role="status" aria-label={t('history.loading')} />
        ) : list.length === 0 ? (
          <p className={styles.empty}>{t('history.empty')}</p>
        ) : (
          <ul className={styles.history}>
            {list.slice(0, 30).map((item, i) => {
              const e = explainAt(kind, i)
              if (e.error) return null
              return (
                <li key={`${item.source}-${item.id ?? item.at}-${i}`} className={styles.row}>
                  <span className={styles.rowDate}>{dateOf(item.at)}</span>
                  <strong className={styles.rowValue}>
                    {valueOf(kind, item)}
                    {kind === 'sugar' && <span className={styles.rowNote}> · {t(`sugar.contexts.${item.context}`)}</span>}
                  </strong>
                  <LevelPill level={e.level} size="sm" />
                  <span className={styles.rowSource}>{t(`sources.${item.source}`)}</span>
                  <span className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.link}
                      onClick={() => setShown({ explanation: e, meta: `${dateOf(item.at)} · ${t(`sources.${item.source}`)}` })}
                    >
                      {t('history.explain')}
                    </button>
                    {item.source === 'mine' && (
                      <button type="button" className={styles.iconBtn} onClick={() => remove(item)} aria-label={t('history.delete', { date: dateOf(item.at) })}>
                        <Trash2 size={16} strokeWidth={2.2} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <p className={styles.help}>{t('history.note')}</p>
      </section>
    </div>
  )
}

function Choices({ legend, value, options, label, onChange }) {
  return (
    <fieldset className={tools.field}>
      <legend className={tools.fieldLabel}>{legend}</legend>
      <div className={tools.choices}>
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} className={clsx(tools.choice, value === o && tools.choiceOn)} onClick={() => onChange(o)}>
            {label(o)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
