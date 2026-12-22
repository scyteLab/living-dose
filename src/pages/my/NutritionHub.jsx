import { useTranslation } from 'react-i18next'
import { Barcode, BookOpenText, Bot, CalendarDays, NotebookPen, Package, Salad, ScanLine, ShoppingCart } from 'lucide-react'
import TodayMeals from '@/components/dashboard/TodayMeals'
import { FeatureGrid, HubCard, HubHeader, Stat } from '@/components/member/Hub'
import styles from '@/components/member/Hub.module.css'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useMealPlan from '@/hooks/useMealPlan'
import { RECIPES } from '@/data/recipes'

const todayIndex = () => (new Date().getDay() + 6) % 7

/** My Nutrition: today's meals, daily targets, the planner, Snap your plate and recipes. */
export default function NutritionHub() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('nav.nutrition'))
  const { user } = useAuth()
  const mp = useMealPlan(user)

  if (mp.loading || !mp.plan) return <div className={styles.loading} role="status" aria-label={t('nav.nutrition')} />

  const di = mp.weekOffset === 0 ? todayIndex() : 0
  const day = mp.plan.days[di]
  const tg = mp.targets

  const tools = [
    { key: 'plan', to: '/plan', icon: CalendarDays, tone: 'ember', label: t('nutrition.tools.plan.title'), body: t('nutrition.tools.plan.body') },
    { key: 'diary', to: '/nutrition/diary', icon: NotebookPen, tone: 'ember', label: t('nutrition.tools.diary.title'), body: t('nutrition.tools.diary.body') },
    { key: 'snap', to: '/scan', icon: ScanLine, tone: 'ember', label: t('nutrition.tools.snap.title'), body: t('nutrition.tools.snap.body') },
    {
      key: 'recipes',
      to: '/learn?kind=recipe',
      icon: BookOpenText,
      tone: 'leaf',
      label: t('nutrition.tools.recipes.title'),
      body: t('nutrition.tools.recipes.body', { count: RECIPES.length }),
    },
    { key: 'list', to: '/plan', icon: ShoppingCart, tone: 'leaf', label: t('nutrition.tools.list.title'), body: t('nutrition.tools.list.body') },
    { key: 'packs', to: '/shop?c=packs', icon: Package, tone: 'leaf', label: t('nutrition.tools.packs.title'), body: t('nutrition.tools.packs.body') },
    {
      key: 'assistant',
      to: '/nutrition/assistant',
      icon: Bot,
      tone: 'ember',
      label: t('nutrition.tools.assistant.title'),
      body: t('nutrition.tools.assistant.body'),
    },
    { key: 'barcode', icon: Barcode, label: t('nutrition.tools.barcode.title'), body: t('nutrition.tools.barcode.body'), soon: true },
  ]

  return (
    <div className={styles.page}>
      <HubHeader icon={Salad} tone="ember" title={t('nav.nutrition')} intro={t('nutrition.intro')} />

      <div className={styles.row}>
        <TodayMeals day={day} dayIndex={di} eaten={mp.week.eaten} onToggle={(slot) => mp.toggleEaten(di, slot)} target={tg.kcal} />
        <HubCard title={t('nutrition.targetsTitle')}>
          <dl className={styles.stats}>
            <Stat label={t('nutrition.kcal')} value={tg.kcal.toLocaleString()} note={t('nutrition.perDay')} />
            {tg.protein != null && <Stat label={t('nutrition.protein')} value={`${tg.protein} g`} note={t('nutrition.perDay')} />}
            {tg.saltMax != null && <Stat label={t('nutrition.salt')} value={`${tg.saltMax} g`} note={t('nutrition.max')} />}
            {tg.fibre != null && <Stat label={t('nutrition.fibre')} value={`${tg.fibre} g`} note={t('nutrition.atLeast')} />}
          </dl>
          <p className={styles.small}>{tg.basis === 'healthCheck' ? t('nutrition.targetsFromCheck') : t('nutrition.targetsDefault')}</p>
        </HubCard>
      </div>

      <FeatureGrid title={t('nutrition.toolsTitle')} items={tools} />
    </div>
  )
}
