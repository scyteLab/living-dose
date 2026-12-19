import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Check } from 'lucide-react'
import clsx from 'clsx'
import AuthLayout from '@/components/auth/AuthLayout'
import Stepper from '@/components/auth/Stepper'
import { PlanSummaryVisual } from '@/components/auth/PanelVisuals'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { saveProfile } from '@/lib/auth'
import { clearPrefill, getPrefill } from '@/lib/authFlow'
import { GOALS } from '@/lib/member/recommend'
import styles from './Auth.module.css'

const WHO = ['me', 'family', 'abroad']

const TONE = {
  eat: 'leaf',
  weight: 'ember',
  gain: 'ember',
  sugar: 'sky',
  heart: 'sky',
  pregnancy: 'plum',
  kids: 'leaf',
  fitness: 'ember',
  mind: 'plum',
  prevent: 'sky',
  energy: 'ember',
}

/**
 * One short screen after sign-up: what would you like help with?
 * Everything else (health details, family, display) comes later, one step at a time
 * from the dashboard, so new members reach their dashboard in seconds.
 */
export default function Onboarding() {
  const { t } = useTranslation('auth')
  useDocumentTitle(t('about.docTitle'))
  const navigate = useNavigate()
  const { user } = useAuth()

  const [prefill] = useState(getPrefill)
  const [who, setWho] = useState(prefill?.household ?? user?.user_metadata?.household ?? 'me')
  const [goals, setGoals] = useState(prefill?.goals ?? user?.user_metadata?.goals ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const toggleGoal = (id) => setGoals((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]))

  const chosenGoals = useMemo(() => GOALS.filter((g) => goals.includes(g)).map((id) => ({ id, tone: TONE[id], label: t(`about.goals.${id}`) })), [goals, t])

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await saveProfile(user, { household: who, goals })
      clearPrefill()
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.kind ?? 'generic')
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      width="lg"
      back={{ to: '/', label: t('backHome') }}
      panel={{
        title: t('about.panelTitle'),
        sub: t('about.panelSub'),
        visual: <PlanSummaryVisual whoLabel={t(`about.who.${who}.title`)} goals={chosenGoals} />,
      }}
      footer={t('about.footer')}
    >
      <Stepper current={2} />
      <header className={styles.head}>
        <h1 className={styles.title}>{t('about.goalsTitle')}</h1>
        <p className={styles.lead}>{t('about.goalsLead')}</p>
      </header>

      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <fieldset className={styles.fieldset}>
          <legend className="sr-only">{t('about.goalsTitle')}</legend>
          <div className={styles.goalChips}>
            {GOALS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={goals.includes(id)}
                className={clsx(styles.goalChip, goals.includes(id) && styles[`goal_${TONE[id]}`])}
                onClick={() => toggleGoal(id)}
              >
                {goals.includes(id) && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                {t(`about.goals.${id}`)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.subTitle}>{t('about.whoShort')}</legend>
          <div className={styles.goalChips}>
            {WHO.map((id) => (
              <label key={id} className={clsx(styles.goalChip, who === id && styles.goal_leaf)}>
                <input type="radio" name="who" value={id} checked={who === id} onChange={() => setWho(id)} className="sr-only" />
                {who === id && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                {t(`about.who.${id}.title`)}
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p className={styles.formError} role="alert">
            {t(`errors.${error}`)}
          </p>
        )}

        <Button type="submit" size="lg" className={styles.submit} data-ready="true" disabled={busy}>
          {busy ? t('saving') : t('about.submitDashboard')}
          {!busy && <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />}
        </Button>
      </form>

      <Link to="/" className={styles.skip} onClick={clearPrefill}>
        {t('about.skip')}
      </Link>
    </AuthLayout>
  )
}
