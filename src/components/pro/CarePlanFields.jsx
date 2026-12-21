import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import Field from '@/components/ui/Field'
import staff from '@/components/staff/Staff.module.css'
import { GOAL_SUGGESTIONS, MEAL_FOCUS, MONITOR, hasPlanSections } from '@/lib/care/carePlan'
import styles from './CarePlanFields.module.css'

const DEFAULT_TARGET = { weight: '', bp: { targetSys: 130, targetDia: 85 }, sugar: 100, water: 8, activity: 30 }

/**
 * The optional parts of a care plan, under the summary and next steps:
 * meal focus, advice, medicines, tests, home checks, goals and warning signs.
 */
export default function CarePlanFields({ plan, onChange }) {
  const { t } = useTranslation('pro')
  const set = (key, value) => onChange({ ...plan, [key]: value })
  const toggle = (key, value) => {
    const list = plan[key] ?? []
    set(key, list.includes(value) ? list.filter((x) => x !== value) : [...list, value])
  }
  const tests = plan.tests?.length ? plan.tests : ['']
  const goals = plan.goals ?? []
  const goalOf = (type) => goals.find((g) => g.type === type)
  const setGoal = (type, patch) =>
    set(
      'goals',
      goals.map((g) => (g.type === type ? { ...g, ...patch } : g)),
    )
  const toggleGoal = (type) =>
    goalOf(type)
      ? set(
          'goals',
          goals.filter((g) => g.type !== type),
        )
      : set('goals', [...goals, type === 'bp' ? { type, ...DEFAULT_TARGET.bp } : { type, target: DEFAULT_TARGET[type] }])

  return (
    <details className={styles.more} open={hasPlanSections(plan)}>
      <summary className={styles.summary}>{t('plan.more')}</summary>
      <p className={staff.small}>{t('plan.moreHint')}</p>

      <fieldset className={styles.group}>
        <legend className={staff.label}>{t('plan.mealFocus')}</legend>
        <div className={styles.chips}>
          {MEAL_FOCUS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={plan.mealFocus?.includes(f) ?? false}
              className={clsx(styles.chip, plan.mealFocus?.includes(f) && styles.chipOn)}
              onClick={() => toggle('mealFocus', f)}
            >
              {t(`plan.focus.${f}`)}
            </button>
          ))}
        </div>
      </fieldset>

      <Field label={t('plan.nutrition')}>
        <textarea
          rows={3}
          maxLength={800}
          value={plan.nutrition ?? ''}
          onChange={(e) => set('nutrition', e.target.value)}
          placeholder={t('plan.nutritionHint')}
        />
      </Field>
      <Field label={t('plan.activity')}>
        <textarea rows={2} maxLength={500} value={plan.activity ?? ''} onChange={(e) => set('activity', e.target.value)} placeholder={t('plan.activityHint')} />
      </Field>
      <Field label={t('plan.medicines')} hint={t('plan.medicinesHint')}>
        <textarea rows={3} maxLength={800} value={plan.medicines ?? ''} onChange={(e) => set('medicines', e.target.value)} />
      </Field>

      <fieldset className={staff.steps}>
        <legend className={staff.label}>{t('plan.tests')}</legend>
        {tests.map((x, i) => (
          <div key={i} className={staff.stepRow}>
            <span className={staff.stepNum}>{i + 1}</span>
            <input
              value={x}
              maxLength={120}
              aria-label={`${t('plan.tests')} ${i + 1}`}
              placeholder={i === 0 ? t('plan.testHint') : ''}
              onChange={(e) =>
                set(
                  'tests',
                  tests.map((v, j) => (j === i ? e.target.value : v)),
                )
              }
            />
            {tests.length > 1 && (
              <button
                type="button"
                className={staff.iconButton}
                aria-label={t('plan.removeTest', { n: i + 1 })}
                onClick={() =>
                  set(
                    'tests',
                    tests.filter((_, j) => j !== i),
                  )
                }
              >
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {tests.length < 6 && (
          <button type="button" className={staff.rowLink} onClick={() => set('tests', [...tests, ''])}>
            <Plus size={15} strokeWidth={2.4} aria-hidden="true" /> {t('plan.addTest')}
          </button>
        )}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={staff.label}>{t('plan.monitor')}</legend>
        <div className={styles.chips}>
          {MONITOR.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={plan.monitor?.includes(m) ?? false}
              className={clsx(styles.chip, plan.monitor?.includes(m) && styles.chipOn)}
              onClick={() => toggle('monitor', m)}
            >
              {t(`plan.monitorItems.${m}`)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={staff.label}>{t('plan.goals')}</legend>
        <p className={staff.small}>{t('plan.goalsHint')}</p>
        <div className={styles.goals}>
          {GOAL_SUGGESTIONS.map((type) => {
            const g = goalOf(type)
            return (
              <div key={type} className={styles.goalRow}>
                <label className={styles.goalCheck}>
                  <input type="checkbox" checked={Boolean(g)} onChange={() => toggleGoal(type)} />
                  {t(`plan.goalTypes.${type}`)}
                </label>
                {g &&
                  (type === 'bp' ? (
                    <span className={styles.goalInputs}>
                      <input type="number" aria-label={t('plan.bpSys')} value={g.targetSys} onChange={(e) => setGoal(type, { targetSys: e.target.value })} />
                      /
                      <input type="number" aria-label={t('plan.bpDia')} value={g.targetDia} onChange={(e) => setGoal(type, { targetDia: e.target.value })} />
                      <span>mmHg</span>
                    </span>
                  ) : (
                    <span className={styles.goalInputs}>
                      <input
                        type="number"
                        aria-label={t(`plan.goalTypes.${type}`)}
                        value={g.target}
                        onChange={(e) => setGoal(type, { target: e.target.value })}
                      />
                      <span>{t(`plan.goalUnits.${type}`)}</span>
                    </span>
                  ))}
              </div>
            )
          })}
        </div>
      </fieldset>

      <Field label={t('plan.warning')}>
        <textarea rows={3} maxLength={500} value={plan.warning ?? ''} onChange={(e) => set('warning', e.target.value)} placeholder={t('plan.warningHint')} />
      </Field>
      {!plan.warning && (
        <button type="button" className={staff.rowLink} onClick={() => set('warning', t('plan.warningDefault'))}>
          <Plus size={15} strokeWidth={2.4} aria-hidden="true" /> {t('plan.useStandardWarning')}
        </button>
      )}
    </details>
  )
}
