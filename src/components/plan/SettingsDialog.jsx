import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Minus, Plus, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import Segmented from '@/components/auth/Segmented'
import { MultiChoice } from '@/components/healthCheck/Controls'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import { eligible } from '@/lib/mealPlan/generate'
import { AVOID_GROUPS, DIETS, HEALTH_NEEDS, NEEDS_DIETITIAN, dietOn } from '@/lib/mealPlan/preferences'
import FoodPicker from './FoodPicker'
import styles from './Plan.module.css'

const BUDGETS = ['low', 'balanced', 'flexible']
const LEVEL = { low: 1, balanced: 2, flexible: 3 }

export default function SettingsDialog({ open, settings, onSave, onClose, estimate, focus }) {
  const { t } = useTranslation('plan')
  return (
    <Dialog open={open} onClose={onClose} title={t('settings.title')} description={t('settings.intro')} closeLabel={t('settings.cancel')}>
      {/* Remount the form each time it opens so it starts from the saved settings */}
      {open && <SettingsForm settings={settings} onSave={onSave} onClose={onClose} estimate={estimate} focus={focus} />}
    </Dialog>
  )
}

function SettingsForm({ settings, onSave, onClose, estimate, focus = {} }) {
  const { t } = useTranslation('plan')
  const [draft, setDraft] = useState(settings)
  const [unknownAvoid, setUnknownAvoid] = useState(null)
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const toggle = (key, id) => set({ [key]: draft[key].includes(id) ? draft[key].filter((x) => x !== id) : [...draft[key], id] })
  const toggleDiet = (diet) => {
    const on = dietOn(diet, draft.avoid)
    set({ avoid: on ? draft.avoid.filter((g) => !DIETS[diet].includes(g)) : [...new Set([...draft.avoid, ...DIETS[diet]])] })
  }

  // What each budget level means for this person: typical meals, and the week's shopping at shop prices
  const naira = (n) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)
  const draftKey = JSON.stringify({ ...draft, budget: null })
  const costs = useMemo(
    () => (estimate ? Object.fromEntries(BUDGETS.map((b) => [b, estimate({ ...JSON.parse(draftKey), budget: b })])) : null),
    [estimate, draftKey],
  )
  const examples = useMemo(() => {
    const rules = JSON.parse(draftKey)
    const level = LEVEL[draft.budget]
    const seen = new Set()
    return ['lunch', 'dinner', 'breakfast']
      .flatMap((slot) => eligible(slot, rules, focus).filter((r) => r.cost === level))
      .filter((r) => !seen.has(r.id) && seen.add(r.id))
      .slice(0, 4)
      .map((r) => r.name)
  }, [draftKey, draft.budget, focus])
  const needsDietitian = draft.health.some((h) => NEEDS_DIETITIAN.includes(h))

  return (
    <form
      className={styles.settings}
      onSubmit={(e) => {
        e.preventDefault()
        onSave(draft)
      }}
    >
      <div className={styles.settingRow}>
        <span id="household-label" className={styles.settingLabel}>
          {t('settings.household')}
        </span>
        <div className={styles.stepper} role="group" aria-labelledby="household-label">
          <button
            type="button"
            onClick={() => set({ household: Math.max(1, draft.household - 1) })}
            aria-label={t('settings.fewer')}
            disabled={draft.household <= 1}
          >
            <Minus size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
          <span aria-live="polite">{draft.household}</span>
          <button type="button" onClick={() => set({ household: Math.min(12, draft.household + 1) })} aria-label={t('settings.more')}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={styles.settingBlock}>
        <span className={styles.settingLabel}>{t('settings.budget')}</span>
        <p className={styles.muted}>{t('settings.budgetHow')}</p>
        <Segmented
          label={t('settings.budget')}
          value={draft.budget}
          onChange={(budget) => set({ budget })}
          options={BUDGETS.map((v) => ({ value: v, label: t(`settings.budgetOptions.${v}`) }))}
        />
        <div className={styles.budgetCard} aria-live="polite">
          <p className={styles.budgetWhat}>{t(`settings.budgetMeans.${draft.budget}`)}</p>
          {examples.length > 0 && (
            <>
              <p className={styles.budgetSub}>{t('settings.budgetExamples')}</p>
              <ul className={styles.budgetMeals}>
                {examples.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </>
          )}
          {costs && (
            <>
              <p className={styles.budgetSub}>{t('settings.budgetCost', { count: draft.household })}</p>
              <div className={styles.costRow}>
                {BUDGETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={clsx(styles.costCell, draft.budget === b && styles.costOn)}
                    onClick={() => set({ budget: b })}
                    aria-pressed={draft.budget === b}
                  >
                    <span>{t(`settings.budgetOptions.${b}`)}</span>
                    <strong>{naira(costs[b])}</strong>
                  </button>
                ))}
              </div>
              <p className={styles.fine}>{t('settings.budgetCostNote')}</p>
            </>
          )}
        </div>
      </div>

      <div className={styles.settingBlock}>
        <MultiChoice
          legend={t('settings.health')}
          help={t('settings.healthHint')}
          options={HEALTH_NEEDS.map((id) => ({ value: id, label: t(`settings.healthOptions.${id}`) }))}
          values={draft.health}
          onToggle={(id) => toggle('health', id)}
        />
        {needsDietitian && (
          <p className={styles.dietitianNote}>
            <Stethoscope size={18} strokeWidth={2} aria-hidden="true" />
            <span>
              {t('settings.dietitianNote')}{' '}
              <Link to="/care" onClick={onClose}>
                {t('settings.dietitianLink')}
              </Link>
            </span>
          </p>
        )}
      </div>

      <div className={styles.settingBlock}>
        <span className={styles.settingLabel}>{t('settings.avoid')}</span>
        <p className={styles.muted}>{t('settings.avoidHint')}</p>
        <p className={styles.budgetSub}>{t('settings.diets')}</p>
        <div className={styles.dietRow}>
          {Object.keys(DIETS).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={dietOn(d, draft.avoid)}
              className={clsx(styles.dietBtn, dietOn(d, draft.avoid) && styles.dietOn)}
              onClick={() => toggleDiet(d)}
            >
              {t(`settings.dietOptions.${d}`)}
            </button>
          ))}
        </div>
        <MultiChoice
          legend={t('settings.avoidGroups')}
          options={AVOID_GROUPS.map((id) => ({ value: id, label: t(`settings.avoidOptions.${id}`) }))}
          values={draft.avoid}
          onToggle={(id) => toggle('avoid', id)}
        />
        <FoodPicker
          label={t('settings.avoidMore')}
          help={t('settings.avoidMoreHint')}
          placeholder={t('settings.avoidPlaceholder')}
          selected={draft.avoidFoods}
          tone="berry"
          onAdd={(ids) => {
            set({ avoidFoods: [...draft.avoidFoods, ...ids] })
            setUnknownAvoid(null)
          }}
          onRemove={(id) => set({ avoidFoods: draft.avoidFoods.filter((x) => x !== id) })}
          onUnknown={(food) => setUnknownAvoid(food)}
        />
        {unknownAvoid && (
          <p className={styles.muted} role="status">
            {t('settings.avoidUnknown', { food: unknownAvoid })}
          </p>
        )}
      </div>

      <label className={styles.switchRow}>
        <span className={styles.settingLabel}>{t('settings.snacks')}</span>
        <input type="checkbox" role="switch" checked={draft.snacks} onChange={(e) => set({ snacks: e.target.checked })} />
      </label>

      <div className={styles.settingsActions}>
        <Button variant="outline" onClick={onClose}>
          {t('settings.cancel')}
        </Button>
        <Button type="submit">{t('settings.save')}</Button>
      </div>
    </form>
  )
}
