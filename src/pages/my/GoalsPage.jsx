import { useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Activity, Check, Droplet, GlassWater, HeartPulse, Pencil, Plus, Scale, Target, Trash2, Trophy } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import styles from '@/components/member/Tools.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useCheckins from '@/hooks/useCheckins'
import useDashboard from '@/hooks/useDashboard'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useGoals from '@/hooks/useGoals'
import { fromRecord, healthyWeight } from '@/lib/calculators/calc'
import { GOAL_TYPES, deadlineIn, goalStatus } from '@/lib/goals/goals'
import { loadLatestResult } from '@/lib/healthCheck/storage'
import { formatLocale } from '@/i18n'

const ICON = { weight: Scale, bp: HeartPulse, sugar: Droplet, water: GlassWater, activity: Activity, custom: Pencil }
const TONE = { weight: 'ember', bp: 'sky', sugar: 'sky', water: 'sky', activity: 'plum', custom: 'leaf' }
const STATE_TONE = { achieved: 'leaf', onTrack: 'leaf', behind: 'ember', overdue: 'berry', started: 'grey' }
const DEADLINES = [1, 3, 6]

const show = (type, v) => (v == null ? '–' : type === 'bp' ? `${v.sys}/${v.dia}` : v)

function goalTitle(t, g) {
  if (g.type === 'custom') return g.title
  if (g.type === 'bp') return t('goals.titles.bp', { sys: g.target.sys, dia: g.target.dia })
  return t(`goals.titles.${g.type}`, { target: g.target, count: g.target })
}

function NumberInput({ label, value, onChange, unit, autoFocus }) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <div className={styles.numberWrap}>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          className={styles.number}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          autoFocus={autoFocus}
        />
        {unit && <span className={styles.unit}>{unit}</span>}
      </div>
    </div>
  )
}

/** Add-a-goal form. Shown in place on the page, not in a pop-up. */
function GoalForm({ initial, suggestions, onSave, onCancel }) {
  const { t, i18n } = useTranslation('member')
  const [type, setType] = useState(initial.type ?? 'weight')
  const [v, setV] = useState(initial)
  const [error, setError] = useState(false)
  const ref = useRef(null)
  const set = (k) => (val) => setV((x) => ({ ...x, [k]: val }))

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const chooseType = (next) => {
    setType(next)
    setError(false)
    // Sensible starting values for each kind of goal
    setV((x) => ({ ...suggestions[next], deadline: x.deadline ?? null, title: x.title }))
  }

  const submit = (e) => {
    e.preventDefault()
    const ok = onSave({ ...v, type })
    setError(!ok)
  }

  const dateText = (iso) =>
    new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00`))

  return (
    <form ref={ref} className={styles.goalForm} onSubmit={submit} noValidate aria-labelledby="goal-form-h">
      <h2 id="goal-form-h" className={styles.calcTitle}>
        {t('goals.form.title')}
      </h2>

      <fieldset className={styles.field}>
        <legend className={styles.fieldLabel}>{t('goals.form.kind')}</legend>
        <div className={styles.typeGrid}>
          {GOAL_TYPES.map((g) => {
            const Icon = ICON[g]
            return (
              <button
                key={g}
                type="button"
                aria-pressed={type === g}
                className={clsx(styles.typeOption, type === g && styles.typeOn)}
                onClick={() => chooseType(g)}
              >
                <span className={clsx(styles.typeIcon, styles[`tint_${TONE[g]}`])} aria-hidden="true">
                  <Icon size={18} strokeWidth={2} />
                </span>
                {t(`goals.types.${g}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className={styles.fields}>
        {type === 'weight' && (
          <>
            <NumberInput label={t('goals.form.weightNow')} value={v.start} onChange={set('start')} unit="kg" />
            <NumberInput label={t('goals.form.weightTarget')} value={v.target} onChange={set('target')} unit="kg" />
          </>
        )}
        {type === 'bp' && (
          <>
            <NumberInput label={t('goals.form.bpTargetSys')} value={v.targetSys} onChange={set('targetSys')} unit="mmHg" />
            <NumberInput label={t('goals.form.bpTargetDia')} value={v.targetDia} onChange={set('targetDia')} unit="mmHg" />
            <NumberInput label={t('goals.form.bpNowSys')} value={v.startSys} onChange={set('startSys')} unit="mmHg" />
            <NumberInput label={t('goals.form.bpNowDia')} value={v.startDia} onChange={set('startDia')} unit="mmHg" />
          </>
        )}
        {type === 'sugar' && (
          <>
            <NumberInput label={t('goals.form.sugarNow')} value={v.start} onChange={set('start')} unit="mg/dL" />
            <NumberInput label={t('goals.form.sugarTarget')} value={v.target} onChange={set('target')} unit="mg/dL" />
          </>
        )}
        {type === 'water' && <NumberInput label={t('goals.form.water')} value={v.target} onChange={set('target')} unit={t('goals.form.glasses')} />}
        {type === 'activity' && <NumberInput label={t('goals.form.activity')} value={v.target} onChange={set('target')} unit={t('goals.form.minutes')} />}
        {type === 'custom' && (
          <div className={clsx(styles.field, styles.fieldWide)}>
            <label htmlFor="goal-title" className={styles.fieldLabel}>
              {t('goals.form.custom')}
            </label>
            <input
              id="goal-title"
              className={styles.text}
              maxLength={80}
              value={v.title ?? ''}
              onChange={(e) => set('title')(e.target.value)}
              placeholder={t('goals.form.customHint')}
            />
          </div>
        )}
      </div>

      {type === 'bp' && <p className={hub.small}>{t('goals.form.bpNote')}</p>}

      <fieldset className={styles.field}>
        <legend className={styles.fieldLabel}>{t('goals.form.by')}</legend>
        <div className={styles.choices}>
          {DEADLINES.map((m) => {
            const iso = deadlineIn(m)
            return (
              <button
                key={m}
                type="button"
                aria-pressed={v.deadline === iso}
                className={clsx(styles.choice, v.deadline === iso && styles.choiceOn)}
                onClick={() => set('deadline')(iso)}
              >
                {t('goals.form.months', { count: m })}
              </button>
            )
          })}
          <button
            type="button"
            aria-pressed={!v.deadline}
            className={clsx(styles.choice, !v.deadline && styles.choiceOn)}
            onClick={() => set('deadline')(null)}
          >
            {t('goals.form.noDate')}
          </button>
        </div>
        {v.deadline && <p className={hub.small}>{t('goals.form.byDate', { date: dateText(v.deadline) })}</p>}
      </fieldset>

      {error && (
        <p className={styles.formError} role="alert">
          {t(`goals.form.error.${type}`)}
        </p>
      )}

      <div className={hub.buttons}>
        <Button type="submit" variant="action">
          <Check size={18} strokeWidth={2.4} aria-hidden="true" />
          {t('goals.form.save')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('goals.form.cancel')}
        </Button>
      </div>
    </form>
  )
}

function GoalCard({ goal, status, onUpdate, onDone, onRemove }) {
  const { t, i18n } = useTranslation('member')
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const Icon = ICON[goal.type]
  const habit = goal.type === 'water' || goal.type === 'activity'
  const dateText = goal.deadline
    ? new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${goal.deadline}T12:00:00`))
    : null

  const save = (e) => {
    e.preventDefault()
    const value = goal.type === 'bp' ? { sys: Number(a), dia: Number(b) } : Number(a)
    const valid = goal.type === 'bp' ? value.sys >= 60 && value.sys <= 260 && value.dia >= 30 && value.dia <= 160 : value > 0 && value < 700
    if (!valid) return
    onUpdate(value)
    setEditing(false)
    setA('')
    setB('')
  }

  let line
  if (habit) line = t('goals.card.habit', { days: status.days, today: status.current, target: goal.target })
  else if (goal.type !== 'custom')
    line = t('goals.card.now', { now: show(goal.type, status.current?.value), start: show(goal.type, goal.start), unit: t(`goals.units.${goal.type}`) })

  return (
    <li className={styles.goal}>
      <div className={styles.goalHead}>
        <span className={clsx(styles.typeIcon, styles.goalIcon, styles[`tint_${TONE[goal.type]}`])} aria-hidden="true">
          <Icon size={20} strokeWidth={2} />
        </span>
        <div className={styles.goalText}>
          <h3 className={styles.goalTitle}>{goalTitle(t, goal)}</h3>
          {line && <p className={hub.small}>{line}</p>}
        </div>
        <span className={clsx(styles.pill, styles[`pill_${STATE_TONE[status.state]}`])}>{t(`goals.states.${status.state}`)}</span>
      </div>

      <div
        className={styles.bar}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(status.progress * 100)}
        aria-label={goalTitle(t, goal)}
      >
        <span className={styles[`fill_${STATE_TONE[status.state]}`]} style={{ width: `${Math.max(status.progress > 0 ? 3 : 0, status.progress * 100)}%` }} />
      </div>

      {dateText && (
        <p className={hub.small}>
          {status.daysLeft >= 0 ? t('goals.card.by', { date: dateText, count: status.daysLeft }) : t('goals.card.was', { date: dateText })}
        </p>
      )}

      {editing ? (
        <form className={styles.updateRow} onSubmit={save}>
          {goal.type === 'bp' ? (
            <>
              <NumberInput label={t('goals.form.sys')} value={a} onChange={setA} unit="mmHg" autoFocus />
              <NumberInput label={t('goals.form.dia')} value={b} onChange={setB} unit="mmHg" />
            </>
          ) : (
            <NumberInput label={t(`goals.card.today_${goal.type}`)} value={a} onChange={setA} unit={t(`goals.units.${goal.type}`)} autoFocus />
          )}
          <div className={hub.buttons}>
            <Button type="submit" size="sm" variant="action">
              {t('goals.card.save')}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              {t('goals.form.cancel')}
            </Button>
          </div>
        </form>
      ) : confirming ? (
        <div className={styles.confirm} role="alert">
          <p>{t('goals.card.deleteAsk')}</p>
          <div className={hub.buttons}>
            <Button size="sm" variant="outline" onClick={onRemove}>
              {t('goals.card.deleteYes')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
              {t('goals.card.deleteNo')}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.goalActions}>
          {['weight', 'bp', 'sugar'].includes(goal.type) && status.state !== 'achieved' && (
            <button type="button" className={styles.chipButton} onClick={() => setEditing(true)}>
              <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
              {t('goals.card.update')}
            </button>
          )}
          {goal.type === 'water' && (
            <Link to="/challenges/water" className={styles.chipButton}>
              <GlassWater size={16} strokeWidth={2.2} aria-hidden="true" />
              {t('goals.card.addWater')}
            </Link>
          )}
          {goal.type === 'activity' && (
            <Link to="/wellness" className={styles.chipButton}>
              <Activity size={16} strokeWidth={2.2} aria-hidden="true" />
              {t('goals.card.logActivity')}
            </Link>
          )}
          {goal.type === 'custom' && (
            <button type="button" className={styles.chipButton} onClick={() => onDone(!goal.done)}>
              <Check size={16} strokeWidth={2.4} aria-hidden="true" />
              {goal.done ? t('goals.card.notDone') : t('goals.card.done')}
            </button>
          )}
          <button type="button" className={clsx(styles.chipButton, styles.chipQuiet)} onClick={() => setConfirming(true)} aria-label={t('goals.card.delete')}>
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

/** Health goals: set a target and a date, and watch progress. */
export default function GoalsPage() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('goals.title'))
  const { user } = useAuth()
  const { goals, add, update, setDone, remove } = useGoals(user.id)
  const ci = useCheckins(user.id)
  const dash = useDashboard(user)
  const [params, setParams] = useSearchParams()
  const [record, setRecord] = useState(null)
  const [now] = useState(() => new Date())
  const [showAchieved, setShowAchieved] = useState(false)

  useEffect(() => {
    let alive = true
    loadLatestResult(user.id)
      .then((r) => alive && setRecord(r ?? null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [user.id])

  // Starting values: the health check and the latest check-in readings
  const me = fromRecord(record)
  const range = healthyWeight(me)
  const bpNow = ci.list.find((c) => c.bp)?.bp
  const sugarNow = ci.list.find((c) => c.sugar != null)?.sugar
  const suggestions = {
    weight: {
      start: me.weightKg,
      target: range ? (range.position === 'below' ? range.min : range.position === 'above' ? range.max : me.weightKg) : undefined,
      deadline: deadlineIn(3),
    },
    bp: { targetSys: 130, targetDia: 85, startSys: bpNow?.systolic, startDia: bpNow?.diastolic, deadline: deadlineIn(3) },
    sugar: { start: sugarNow, target: 100, deadline: deadlineIn(3) },
    water: { target: 8, deadline: null },
    activity: { target: 30, deadline: null },
    custom: { title: '', deadline: deadlineIn(1) },
  }

  // Opened from a calculator ("Set this as a goal") or the empty-state shortcuts
  const fromLink = GOAL_TYPES.includes(params.get('new')) ? params.get('new') : null
  const [formType, setFormType] = useState(fromLink)
  const linkValues = fromLink
    ? { ...(params.get('start') ? { start: params.get('start') } : {}), ...(params.get('target') ? { target: params.get('target') } : {}) }
    : {}

  const openForm = (type) => {
    setFormType(type)
    if (params.get('new')) setParams({}, { replace: true })
  }
  const closeForm = () => {
    setFormType(null)
    if (params.get('new')) setParams({}, { replace: true })
  }

  const statuses = Object.fromEntries(goals.map((g) => [g.id, goalStatus(g, { checkins: ci.list, habits: dash.habits, now })]))
  const active = goals.filter((g) => statuses[g.id].state !== 'achieved' || g.type === 'water' || g.type === 'activity')
  const achieved = goals.filter((g) => !active.includes(g))

  return (
    <div className={hub.page}>
      <HubHeader icon={Target} tone="ember" title={t('goals.title')} intro={t('goals.intro')} />

      {formType ? (
        <GoalForm
          key={formType}
          initial={{ type: formType, ...suggestions[formType], ...linkValues }}
          suggestions={suggestions}
          onCancel={closeForm}
          onSave={(input) => {
            const g = add(input)
            if (g) closeForm()
            return Boolean(g)
          }}
        />
      ) : (
        goals.length > 0 && (
          <div>
            <Button variant="action" onClick={() => openForm('weight')}>
              <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
              {t('goals.add')}
            </Button>
          </div>
        )
      )}

      {goals.length === 0 && !formType && (
        <section className={styles.emptyGoals} aria-labelledby="goals-empty-h">
          <h2 id="goals-empty-h" className={styles.calcTitle}>
            {t('goals.empty.title')}
          </h2>
          <p className={hub.muted}>{t('goals.empty.body')}</p>
          <ul className={styles.starters}>
            {['weight', 'bp', 'water', 'activity', 'sugar', 'custom'].map((g) => {
              const Icon = ICON[g]
              return (
                <li key={g}>
                  <button type="button" className={styles.starter} onClick={() => openForm(g)}>
                    <span className={clsx(styles.typeIcon, styles[`tint_${TONE[g]}`])} aria-hidden="true">
                      <Icon size={18} strokeWidth={2} />
                    </span>
                    {t(`goals.empty.${g}`)}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {active.length > 0 && (
        <section aria-labelledby="goals-active-h">
          <h2 id="goals-active-h" className={hub.sectionTitle}>
            {t('goals.active', { count: active.length })}
          </h2>
          <ul className={styles.goals}>
            {active.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                status={statuses[g.id]}
                onUpdate={(value) => update(g.id, value)}
                onDone={(done) => setDone(g.id, done)}
                onRemove={() => remove(g.id)}
              />
            ))}
          </ul>
        </section>
      )}

      {achieved.length > 0 && (
        <section aria-labelledby="goals-done-h">
          <button type="button" className={styles.achievedToggle} aria-expanded={showAchieved} onClick={() => setShowAchieved((s) => !s)}>
            <Trophy size={18} strokeWidth={2} aria-hidden="true" />
            <span id="goals-done-h">{t('goals.achieved', { count: achieved.length })}</span>
          </button>
          {showAchieved && (
            <ul className={styles.goals}>
              {achieved.map((g) => (
                <GoalCard
                  key={g.id}
                  goal={g}
                  status={statuses[g.id]}
                  onUpdate={(value) => update(g.id, value)}
                  onDone={(done) => setDone(g.id, done)}
                  onRemove={() => remove(g.id)}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      <p className={hub.small}>{t('goals.reminderNote')}</p>
    </div>
  )
}
