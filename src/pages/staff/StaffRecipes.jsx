import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Info, Search } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { RECIPES } from '@/data/recipes'
import { isRecipeHidden, useCatalogVersion } from '@/lib/catalog/catalog'
import { setRecipeHidden } from '@/lib/staff/catalogAdmin'

const MEALS = ['all', 'breakfast', 'lunch', 'dinner', 'snack', 'hidden']

/** Staff → Recipes: choose which recipes appear in meal plans and the library. */
export default function StaffRecipes() {
  const { t } = useTranslation('staff')
  const tp = useTranslation('plan').t
  const tl = useTranslation('learn').t
  useDocumentTitle(t('recipes.title'))
  useCatalogVersion()
  const { firstName, user } = useAuth()
  const staff = { name: firstName || user?.email || 'Staff' }
  const [q, setQ] = useState('')
  const [meal, setMeal] = useState('all')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(false)

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hiddenCount = RECIPES.filter((r) => isRecipeHidden(r.id)).length
  const shown = RECIPES.filter(
    (r) =>
      words.every((w) => `${r.name} ${r.region} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(w)) &&
      (meal === 'all' || (meal === 'hidden' ? isRecipeHidden(r.id) : r.meal === meal)),
  )

  const toggle = async (r) => {
    setBusy(r.id)
    setError(false)
    try {
      await setRecipeHidden(staff, r.id, !isRecipeHidden(r.id))
    } catch {
      setError(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.title}>{t('recipes.title')}</h1>
        <div className={styles.search}>
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <label htmlFor="rec-search" className="sr-only">
            {t('recipes.search')}
          </label>
          <input id="rec-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('recipes.search')} />
        </div>
      </div>
      <p className={styles.muted}>{t('recipes.intro', { count: RECIPES.length, hidden: hiddenCount })}</p>

      <div className={styles.filters} role="group" aria-label={t('recipes.filter')}>
        {MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={meal === m} className={clsx(styles.filter, meal === m && styles.filterOn)} onClick={() => setMeal(m)}>
            {m === 'all'
              ? t('catalogue.all', { count: RECIPES.length })
              : m === 'hidden'
                ? t('catalogue.hiddenFilter', { count: hiddenCount })
                : tp(`slots.${m}`)}
          </button>
        ))}
      </div>
      {error && (
        <p className={styles.errorText} role="alert">
          {t('catalogue.errors.error')}
        </p>
      )}

      <div className={styles.tableWrap}>
        <table className={clsx(styles.table, own.table)}>
          <thead>
            <tr>
              <th scope="col">{t('recipes.cols.recipe')}</th>
              <th scope="col">{t('recipes.cols.meal')}</th>
              <th scope="col">{t('recipes.cols.nutrition')}</th>
              <th scope="col">{t('recipes.cols.show')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const hidden = isRecipeHidden(r.id)
              return (
                <tr key={r.id} className={clsx(hidden && own.rowHidden)}>
                  <td>
                    <Link to={`/learn/recipes/${r.id}`} className={own.recipeName}>
                      {r.name}
                    </Link>
                    <span className={own.meta}>{tl(`regions.${r.region}`)}</span>
                  </td>
                  <td>{tp(`slots.${r.meal}`)}</td>
                  <td className={own.meta}>{t('recipes.nutrition', { kcal: r.kcal, protein: r.protein, salt: r.salt })}</td>
                  <td>
                    <label className={own.switch}>
                      <input type="checkbox" checked={!hidden} disabled={busy === r.id} onChange={() => toggle(r)} />
                      <span>{hidden ? t('recipes.hidden') : t('recipes.shown')}</span>
                    </label>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className={styles.guide}>
        <Info size={18} strokeWidth={2} aria-hidden="true" />
        {t('recipes.note')}
      </p>
    </div>
  )
}
