import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ChefHat, ChevronDown, RefreshCw, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import Button from '@/components/ui/Button'
import { INGREDIENTS } from '@/data/ingredients'
import { RECIPES_BY_ID } from '@/data/recipes'
import { foodName } from '@/lib/mealPlan/foods'
import { coverage, haveSet, kitchenGroups, mealsFromKitchen } from '@/lib/mealPlan/kitchen'
import FoodPicker from './FoodPicker'
import styles from './Kitchen.module.css'

const GROUPS = kitchenGroups(INGREDIENTS.filter((i) => !['salt', 'stock-cube', 'veg-oil', 'palm-oil'].includes(i.id)))
const sameList = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x))

/** "What's in my kitchen": list your food, see meals you can cook, build the week around it. */
export default function KitchenPanel({ kitchen, setKitchen, settings, plan, onFollow, onRecipe }) {
  const { t } = useTranslation('plan')
  const items = kitchen.items
  const setItems = (next) => setKitchen({ ...kitchen, items: next })
  const toggle = (id) => setItems(items.includes(id) ? items.filter((x) => x !== id) : [...items, id])

  const meals = useMemo(() => mealsFromKitchen(kitchen, settings), [kitchen, settings])
  const ready = meals.filter((m) => m.missing.length === 0)
  const almost = meals.filter((m) => m.missing.length > 0).slice(0, 12)
  const following = Boolean(settings.kitchen)
  const outOfDate = following && (!sameList(settings.kitchen.items, items) || settings.kitchen.basics !== kitchen.basics)

  // How much of this week already comes from the kitchen
  const fromKitchen = useMemo(() => {
    if (!items.length) return 0
    const have = haveSet(kitchen)
    const all = plan.days.flatMap((d) => Object.values(d.meals).filter(Boolean))
    return all.filter((m) => coverage(RECIPES_BY_ID[m.recipeId], have) >= 0.6).length
  }, [plan, kitchen, items.length])

  return (
    <section className={styles.kitchen} aria-labelledby="kitchen-title">
      <header className={styles.head}>
        <span className={styles.headIcon} aria-hidden="true">
          <ChefHat size={26} strokeWidth={1.8} />
        </span>
        <div>
          <h2 id="kitchen-title" className={styles.title}>
            {t('kitchen.title')}
          </h2>
          <p className={styles.muted}>{t('kitchen.intro')}</p>
        </div>
      </header>

      <div className={styles.card}>
        <FoodPicker
          label={t('kitchen.add')}
          help={t('kitchen.addHint')}
          placeholder={t('kitchen.placeholder')}
          selected={items}
          custom={kitchen.custom}
          customNote={t('kitchen.customNote')}
          onAdd={(ids) => setItems([...items, ...ids])}
          onRemove={(id) => setItems(items.filter((x) => x !== id))}
          onUnknown={(food) => setKitchen({ ...kitchen, custom: [...new Set([...kitchen.custom, food])] })}
          onRemoveCustom={(food) => setKitchen({ ...kitchen, custom: kitchen.custom.filter((x) => x !== food) })}
        />
        <label className={styles.basics}>
          <input type="checkbox" checked={kitchen.basics !== false} onChange={(e) => setKitchen({ ...kitchen, basics: e.target.checked })} />
          <span>{t('kitchen.basics')}</span>
        </label>
        <div className={styles.quick}>
          <p className={styles.quickTitle}>{t('kitchen.quick')}</p>
          {GROUPS.map((g) => {
            const picked = g.items.filter((i) => items.includes(i.id)).length
            return (
              <details key={g.group} className={styles.group}>
                <summary>
                  {t(`kitchen.groups.${g.group}`)}
                  {picked > 0 && <span className={styles.count}>{picked}</span>}
                  <ChevronDown size={18} strokeWidth={2.2} aria-hidden="true" />
                </summary>
                <div className={styles.chips}>
                  {g.items.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      aria-pressed={items.includes(i.id)}
                      className={clsx(styles.chip, items.includes(i.id) && styles.chipOn)}
                      onClick={() => toggle(i.id)}
                    >
                      {i.name}
                    </button>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
        {items.length > 0 && (
          <button type="button" className={styles.clear} onClick={() => setKitchen({ ...kitchen, items: [], custom: [] })}>
            {t('kitchen.clear')}
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className={clsx(styles.follow, following && styles.followOn)}>
          <div>
            <p className={styles.followTitle}>{following ? t('kitchen.followingTitle') : t('kitchen.followTitle')}</p>
            <p className={styles.muted}>{following ? t('kitchen.followingBody', { count: fromKitchen }) : t('kitchen.followBody')}</p>
          </div>
          <div className={styles.followActions}>
            {!following && (
              <Button type="button" variant="action" onClick={() => onFollow(true)}>
                <Sparkles size={18} strokeWidth={2.2} aria-hidden="true" />
                {t('kitchen.follow')}
              </Button>
            )}
            {outOfDate && (
              <Button type="button" variant="action" onClick={() => onFollow(true)}>
                <RefreshCw size={18} strokeWidth={2.2} aria-hidden="true" />
                {t('kitchen.update')}
              </Button>
            )}
            {following && (
              <button type="button" className={styles.stop} onClick={() => onFollow(false)}>
                {t('kitchen.stop')}
              </button>
            )}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className={styles.results}>
          <h3 className={styles.resultsTitle}>
            <CheckCircle2 size={20} strokeWidth={2.2} aria-hidden="true" />
            {t('kitchen.readyTitle', { count: ready.length })}
          </h3>
          {ready.length === 0 ? (
            <p className={styles.muted}>{t('kitchen.readyNone')}</p>
          ) : (
            <ul className={styles.meals}>
              {ready.map(({ recipe }) => (
                <MealRow key={recipe.id} recipe={recipe} onOpen={() => onRecipe({ recipeId: recipe.id, portion: 1 })} />
              ))}
            </ul>
          )}

          {almost.length > 0 && (
            <>
              <h3 className={styles.resultsTitle}>{t('kitchen.almostTitle')}</h3>
              <ul className={styles.meals}>
                {almost.map(({ recipe, missing }) => (
                  <MealRow key={recipe.id} recipe={recipe} missing={missing} onOpen={() => onRecipe({ recipeId: recipe.id, portion: 1 })} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function MealRow({ recipe, missing = [], onOpen }) {
  const { t } = useTranslation('plan')
  return (
    <li className={styles.meal}>
      <button type="button" className={styles.mealBtn} onClick={onOpen}>
        <span className={styles.mealSlot}>{t(`slots.${recipe.meal}`)}</span>
        <span className={styles.mealName}>{recipe.name}</span>
        <span className={clsx(styles.mealNeed, missing.length === 0 && styles.mealReady)}>
          {missing.length === 0 ? t('kitchen.haveAll') : t('kitchen.need', { list: missing.map(foodName).join(', ') })}
        </span>
      </button>
    </li>
  )
}
