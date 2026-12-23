import { useEffect, useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Calculator, Info, Ruler } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import styles from '@/components/member/Tools.module.css'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { bmi, bodyFat, calories, fromRecord, healthyWeight, waistCheck, water } from '@/lib/calculators/calc'
import { loadLatestResult } from '@/lib/healthCheck/storage'

const CALCS = ['bmi', 'weight', 'calories', 'water', 'bodyFat', 'waist']

// Which answers each calculator needs, in the order they're asked
const FIELDS = {
  bmi: ['heightCm', 'weightKg'],
  weight: ['heightCm', 'weightKg'],
  calories: ['sex', 'age', 'heightCm', 'weightKg', 'activity', 'goal'],
  water: ['weightKg', 'activeMinutes', 'sex', 'stage'],
  bodyFat: ['sex', 'heightCm', 'waistCm', 'neckCm', 'hipCm'],
  waist: ['heightCm', 'waistCm'],
}

const NUMBER_FIELDS = {
  age: { unit: 'years', step: 1 },
  heightCm: { unit: 'cm', step: 1 },
  weightKg: { unit: 'kg', step: 0.1 },
  waistCm: { unit: 'cm', step: 1 },
  neckCm: { unit: 'cm', step: 1 },
  hipCm: { unit: 'cm', step: 1 },
  activeMinutes: { unit: 'min', step: 5 },
}

const CHOICES = {
  sex: ['female', 'male'],
  activity: ['low', 'light', 'moderate', 'high'],
  goal: ['keep', 'lose', 'gain'],
  stage: ['none', 'pregnant', 'breastfeeding'],
}

const TONE = {
  healthy: 'leaf',
  within: 'leaf',
  fit: 'leaf',
  athletic: 'leaf',
  essential: 'sky',
  under: 'sky',
  below: 'sky',
  over: 'ember',
  raised: 'ember',
  average: 'ember',
  above: 'ember',
  obese: 'berry',
  high: 'berry',
}

function compute(calc, v) {
  const n = (k) => (v[k] === '' || v[k] == null ? undefined : Number(v[k]))
  const p = {
    heightCm: n('heightCm'),
    weightKg: n('weightKg'),
    age: n('age'),
    waistCm: n('waistCm'),
    neckCm: n('neckCm'),
    hipCm: n('hipCm'),
    activeMinutes: n('activeMinutes') ?? 0,
    sex: v.sex,
    activity: v.activity,
    goal: v.goal,
    stage: v.sex === 'female' ? v.stage : 'none',
  }
  switch (calc) {
    case 'bmi':
      return bmi(p)
    case 'weight':
      return healthyWeight(p)
    case 'calories':
      return calories(p)
    case 'water':
      return water(p)
    case 'bodyFat':
      return bodyFat(p)
    case 'waist':
      return waistCheck(p)
    default:
      return null
  }
}

function Field({ name, value, onChange, hidden }) {
  const { t } = useTranslation('member')
  const id = useId()
  if (hidden) return null

  if (CHOICES[name]) {
    return (
      <fieldset className={styles.field}>
        <legend className={styles.fieldLabel}>{t(`calc.fields.${name}`)}</legend>
        <div className={styles.choices}>
          {CHOICES[name].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={value === c}
              className={clsx(styles.choice, value === c && styles.choiceOn)}
              onClick={() => onChange(name, c)}
            >
              {t(`calc.choices.${name}.${c}`)}
            </button>
          ))}
        </div>
      </fieldset>
    )
  }

  const { unit, step } = NUMBER_FIELDS[name]
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {t(`calc.fields.${name}`)}
      </label>
      <div className={styles.numberWrap}>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min="0"
          className={styles.number}
          value={value ?? ''}
          onChange={(e) => onChange(name, e.target.value)}
        />
        <span className={styles.unit}>{t(`calc.units.${unit}`)}</span>
      </div>
    </div>
  )
}

function Result({ calc, r, values }) {
  const { t } = useTranslation('member')
  if (!r) {
    return (
      <div className={clsx(styles.result, styles.resultEmpty)}>
        <p className={styles.resultHint}>{t('calc.fillIn')}</p>
      </div>
    )
  }

  let big
  let unit = null
  let band = null
  let action = null
  switch (calc) {
    case 'bmi':
      big = r.value
      band = r.band
      if (r.band !== 'healthy') action = { to: '/health/calculators?c=weight', label: t('calc.actions.seeWeight') }
      break
    case 'weight':
      big = `${r.min}–${r.max}`
      unit = 'kg'
      band = r.position
      if (r.position === 'above')
        action = { to: `/health/goals?new=weight&start=${values.weightKg}&target=${r.max}`, label: t('calc.actions.weightGoal', { kg: r.max }) }
      if (r.position === 'below')
        action = { to: `/health/goals?new=weight&start=${values.weightKg}&target=${r.min}`, label: t('calc.actions.weightGoal', { kg: r.min }) }
      break
    case 'calories':
      big = r.target.toLocaleString()
      unit = 'kcal'
      action = { to: '/plan', label: t('calc.actions.plan') }
      break
    case 'water':
      big = r.litres
      unit = 'L'
      action = { to: `/health/goals?new=water&target=${Math.min(16, r.glasses)}`, label: t('calc.actions.waterGoal', { count: r.glasses }) }
      break
    case 'bodyFat':
      big = r.value
      unit = '%'
      band = r.band
      break
    case 'waist':
      big = r.value
      band = r.band
      if (r.band !== 'healthy') action = { to: '/care?s=dietitian', label: t('calc.actions.dietitian') }
      break
    default:
      break
  }

  return (
    <div className={clsx(styles.result, band && styles[`result_${TONE[band]}`])} aria-live="polite">
      <p className={styles.resultLabel}>{t(`calc.${calc}.resultLabel`)}</p>
      <p className={styles.resultValue}>
        {big}
        {unit && <span className={styles.resultUnit}> {unit}</span>}
      </p>
      {band && <p className={clsx(styles.pill, styles[`pill_${TONE[band]}`])}>{t(`calc.bands.${calc}.${band}`)}</p>}
      <p className={styles.resultText}>
        {t(calc === 'weight' ? `calc.weight.explain.${band ?? 'range'}` : band ? `calc.${calc}.explain.${band}` : `calc.${calc}.explain`, {
          value: r.value,
          min: r.min,
          max: r.max,
          toGo: r.toGo,
          aim: r.aim,
          keep: r.keep?.toLocaleString(),
          bmr: r.bmr?.toLocaleString(),
          count: r.glasses,
        })}
      </p>
      {calc === 'waist' && <p className={styles.resultText}>{t('calc.waist.meaning', { ratio: r.value, pct: Math.round(r.value * 100) })}</p>}
      {action && (
        <Link to={action.to} className={styles.resultAction}>
          {action.label}
          <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}

/** Health calculators: BMI, healthy weight, calories, water, body fat and waist check. */
export default function CalculatorsPage() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('calc.title'))
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const calc = CALCS.includes(params.get('c')) ? params.get('c') : 'bmi'
  const [values, setValues] = useState({ sex: 'female', activity: 'light', goal: 'keep', stage: 'none' })
  const [filled, setFilled] = useState(false)

  // Start from the latest health check so most people type nothing
  useEffect(() => {
    let alive = true
    loadLatestResult(user.id)
      .then((r) => {
        if (!alive) return
        const pre = fromRecord(r)
        if (Object.keys(pre).length) {
          setValues((v) => ({ ...v, ...pre }))
          setFilled(true)
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [user.id])

  const onChange = (name, value) => setValues((v) => ({ ...v, [name]: value }))
  const pick = (c) => setParams({ c }, { replace: true })
  const result = compute(calc, values)

  return (
    <div className={hub.page}>
      <HubHeader icon={Calculator} tone="sky" title={t('calc.title')} intro={t('calc.intro')} />

      <div className={styles.tabs} role="group" aria-label={t('calc.pick')}>
        {CALCS.map((c) => (
          <button key={c} type="button" aria-pressed={calc === c} className={clsx(styles.tab, calc === c && styles.tabOn)} onClick={() => pick(c)}>
            {t(`calc.${c}.name`)}
          </button>
        ))}
      </div>

      <section className={styles.calcCard} aria-labelledby="calc-h">
        <div className={styles.calcInputs}>
          <h2 id="calc-h" className={styles.calcTitle}>
            {t(`calc.${calc}.name`)}
          </h2>
          <p className={hub.small}>{t(`calc.${calc}.what`)}</p>
          {filled && <p className={styles.filled}>{t('calc.filled')}</p>}
          <div className={styles.fields}>
            {FIELDS[calc].map((f) => (
              <Field
                key={f}
                name={f}
                value={values[f]}
                onChange={onChange}
                hidden={(f === 'hipCm' && values.sex !== 'female') || (f === 'stage' && values.sex !== 'female')}
              />
            ))}
          </div>
          {(calc === 'bodyFat' || calc === 'waist') && (
            <p className={styles.measure}>
              <Ruler size={16} strokeWidth={2} aria-hidden="true" />
              {t(`calc.${calc}.howTo`)}
            </p>
          )}
        </div>
        <Result calc={calc} r={result} values={values} />
      </section>

      <p className={hub.notice}>
        <Info size={18} strokeWidth={2} aria-hidden="true" />
        {t('calc.disclaimer')}
      </p>
    </div>
  )
}
