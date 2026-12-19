import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarCheck, Camera, Check, CupSoda, Lightbulb, NotebookPen, Plus, Search, X } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import styles from '@/components/member/Diary.module.css'
import useAuth from '@/hooks/useAuth'
import useDiary from '@/hooks/useDiary'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useMealPlan from '@/hooks/useMealPlan'
import { FOODS, FOODS_BY_ID } from '@/data/foods'
import { RECIPES, RECIPES_BY_ID } from '@/data/recipes'
import { QUICK_PICKS, SLOTS, dayLog, lastSevenDays, recentFoods, weekReport } from '@/lib/diary/foodDiary'
import { PORTIONS, searchFoods } from '@/lib/scan/diary'
import { formatLocale } from '@/i18n'

const SIZE = { 0.75: 'small', 1: 'normal', 1.5: 'large' }
const foodOf = ({ source, id }) => (source === 'recipe' ? RECIPES_BY_ID[id] : FOODS_BY_ID[id])

function Chip({ item, onPick }) {
  const f = foodOf(item)
  if (!f) return null
  return (
    <button type="button" className={styles.quickChip} onClick={() => onPick(item)}>
      <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
      {f.name}
    </button>
  )
}

/** Search and add, shown in place under a meal. */
function AddPanel({ slot, recent, onAdd, onClose }) {
  const { t } = useTranslation('member')
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState(null)
  const inputId = useId()
  const results = useMemo(() => searchFoods(query, { foods: FOODS, recipes: RECIPES }), [query])
  const quick = (QUICK_PICKS[slot] ?? []).map((id) => ({ source: 'food', id })).filter((x) => FOODS_BY_ID[x.id])

  const pick = (item) => {
    onAdd(item)
    setAdded(foodOf(item)?.name ?? '')
    setQuery('')
  }

  return (
    <div className={styles.addPanel}>
      <label htmlFor={inputId} className="sr-only">
        {t('diary.searchLabel')}
      </label>
      <div className={styles.searchBox}>
        <Search size={18} strokeWidth={2} aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('diary.searchHint')}
          className={styles.searchInput}
          autoComplete="off"
        />
      </div>

      <p className={styles.added} aria-live="polite">
        {added && (
          <>
            <Check size={16} strokeWidth={2.6} aria-hidden="true" /> {t('diary.added', { name: added })}
          </>
        )}
      </p>

      {query.trim() ? (
        results.length ? (
          <ul className={styles.results}>
            {results.map((r) => (
              <li key={`${r.source}:${r.id}`}>
                <button type="button" className={styles.result} onClick={() => pick({ source: r.source, id: r.id })}>
                  <span className={styles.resultText}>
                    <span className={styles.resultName}>{r.name}</span>
                    <span className={styles.resultMeta}>
                      {r.source === 'recipe' ? t('diary.recipe') : r.portion} · {r.kcal} kcal
                    </span>
                  </span>
                  <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={hub.small}>{t('diary.noResults')}</p>
        )
      ) : (
        <>
          {recent.length > 0 && (
            <>
              <p className={styles.chipLabel}>{t('diary.recent')}</p>
              <div className={styles.chips}>
                {recent.map((item) => (
                  <Chip key={`r-${item.source}:${item.id}`} item={item} onPick={pick} />
                ))}
              </div>
            </>
          )}
          <p className={styles.chipLabel}>{t('diary.popular')}</p>
          <div className={styles.chips}>
            {quick.map((item) => (
              <Chip key={`q-${item.id}`} item={item} onPick={pick} />
            ))}
          </div>
        </>
      )}

      <button type="button" className={styles.doneButton} onClick={onClose}>
        {t('diary.done')}
      </button>
    </div>
  )
}

function Row({ row, onPortion, onRemove }) {
  const { t } = useTranslation('member')
  const kcal = Math.round(row.food.kcal * row.portion)
  return (
    <li className={styles.row}>
      <div className={styles.rowMain}>
        <span className={styles.rowName}>{row.name}</span>
        <span className={styles.rowMeta}>
          {row.kind === 'plan' ? (
            <span className={styles.tag}>
              <CalendarCheck size={12} strokeWidth={2.4} aria-hidden="true" /> {t('diary.fromPlan')}
            </span>
          ) : row.snapped ? (
            <span className={styles.tag}>
              <Camera size={12} strokeWidth={2.4} aria-hidden="true" /> {t('diary.snapped')}
            </span>
          ) : (
            <span>{row.food.portion ?? t('diary.serving')}</span>
          )}
        </span>
      </div>
      <span className={styles.rowKcal}>{kcal} kcal</span>
      {row.kind === 'diary' && (
        <div className={styles.rowTools}>
          <div className={styles.sizes} role="group" aria-label={t('diary.sizeLabel', { name: row.name })}>
            {PORTIONS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={row.portion === p}
                className={clsx(styles.size, row.portion === p && styles.sizeOn)}
                onClick={() => onPortion(p)}
              >
                {t(`diary.sizes.${SIZE[p]}`)}
              </button>
            ))}
          </div>
          <button type="button" className={styles.remove} onClick={onRemove} aria-label={t('diary.remove', { name: row.name })}>
            <X size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

/** Food diary: everything eaten and drunk today (or this week), and a weekly report. */
export default function FoodDiaryPage() {
  const { t, i18n } = useTranslation('member')
  useDocumentTitle(t('diary.title'))
  const { user } = useAuth()
  const mp = useMealPlan(user)
  const diary = useDiary(user.id)
  const [today] = useState(() => new Date())
  const days = useMemo(() => lastSevenDays(today), [today])
  const [date, setDate] = useState(days[6])
  const [open, setOpen] = useState(null)

  const ready = !mp.loading && mp.plan
  const logs = useMemo(
    () => (ready ? days.map((d) => dayLog(d, { entries: diary.entries, seed: user.id, store: mp.store, targets: mp.targets })) : []),
    [ready, days, diary.entries, mp.store, mp.targets, user.id],
  )
  const recent = useMemo(() => recentFoods(diary.entries), [diary.entries])

  if (!ready) return <div className={hub.loading} role="status" aria-label={t('diary.title')} />

  const locale = formatLocale(i18n.language)
  const dayName = (iso, opts) => new Intl.DateTimeFormat(locale, opts).format(new Date(`${iso}T12:00:00`))
  const log = logs[days.indexOf(date)]
  const tg = mp.targets
  const report = weekReport(logs, tg)
  const maxKcal = Math.max(tg.kcal * 1.3, ...report.perDay.map((d) => d.kcal))
  const pct = (n, of) => Math.min(100, Math.round((n / of) * 100))

  return (
    <div className={hub.page}>
      <HubHeader icon={NotebookPen} tone="ember" title={t('diary.title')} intro={t('diary.intro')} />

      <div className={styles.days} role="group" aria-label={t('diary.pickDay')}>
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === date}
            className={clsx(styles.day, d === date && styles.dayOn)}
            onClick={() => {
              setDate(d)
              setOpen(null)
            }}
          >
            <span className={styles.dayName}>{i === 6 ? t('diary.today') : dayName(d, { weekday: 'short' })}</span>
            <span className={styles.dayNum}>{dayName(d, { day: 'numeric' })}</span>
            <span className={clsx(styles.dayDot, logs[i].rows.length && styles.dayDotOn)} aria-hidden="true" />
          </button>
        ))}
      </div>

      <section className={styles.summary} aria-labelledby="diary-sum-h">
        <div className={styles.summaryTop}>
          <div>
            <h2 id="diary-sum-h" className={styles.summaryTitle}>
              {date === days[6] ? t('diary.todayTotal') : dayName(date, { weekday: 'long', day: 'numeric', month: 'long' })}
            </h2>
            <p className={styles.kcalLine}>
              <strong>{log.totals.kcal.toLocaleString()}</strong> {t('diary.ofKcal', { target: tg.kcal.toLocaleString() })}
            </p>
          </div>
          <Link to="/scan" className={styles.snapLink}>
            <Camera size={18} strokeWidth={2} aria-hidden="true" />
            {t('diary.snap')}
          </Link>
        </div>
        <div className={styles.kcalBar} aria-hidden="true">
          <span className={clsx(log.totals.kcal > tg.kcal * 1.1 && styles.over)} style={{ width: `${pct(log.totals.kcal, tg.kcal)}%` }} />
        </div>
        <dl className={styles.nutrients}>
          <div>
            <dt>{t('diary.protein')}</dt>
            <dd>
              {log.totals.protein} <span>/ {tg.protein} g</span>
            </dd>
          </div>
          <div>
            <dt>{t('diary.fibre')}</dt>
            <dd>
              {log.totals.fibre} <span>/ {tg.fibre ?? 30} g</span>
            </dd>
          </div>
          <div>
            <dt>{t('diary.salt')}</dt>
            <dd className={clsx(log.totals.salt > (tg.saltMax ?? 5) && styles.warn)}>
              {log.totals.salt} <span>/ {tg.saltMax ?? 5} g</span>
            </dd>
          </div>
          <div>
            <dt>{t('diary.veg')}</dt>
            <dd>
              {log.totals.veg} <span>/ 5</span>
            </dd>
          </div>
        </dl>
      </section>

      <div className={styles.meals}>
        {SLOTS.map((slot) => {
          const rows = log.bySlot[slot]
          const kcal = rows.reduce((s, r) => s + r.food.kcal * r.portion, 0)
          return (
            <section key={slot} className={styles.meal} aria-labelledby={`meal-${slot}`}>
              <div className={styles.mealHead}>
                <h3 id={`meal-${slot}`} className={styles.mealTitle}>
                  {slot === 'drink' && <CupSoda size={18} strokeWidth={2} aria-hidden="true" />}
                  {t(`diary.slots.${slot}`)}
                  {rows.length > 0 && <span className={styles.mealKcal}>{Math.round(kcal)} kcal</span>}
                </h3>
                {open !== slot && (
                  <button
                    type="button"
                    className={styles.addButton}
                    onClick={() => setOpen(slot)}
                    aria-label={t('diary.addTo', { meal: t(`diary.slots.${slot}`) })}
                  >
                    <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
                    {t('diary.add')}
                  </button>
                )}
              </div>
              {rows.length > 0 ? (
                <ul className={styles.rows}>
                  {rows.map((r) => (
                    <Row key={r.key} row={r} onPortion={(p) => diary.setPortion(r.entryId, r.index, p)} onRemove={() => diary.removeItem(r.entryId, r.index)} />
                  ))}
                </ul>
              ) : (
                open !== slot && <p className={styles.empty}>{t(`diary.emptySlot.${slot}`)}</p>
              )}
              {open === slot && <AddPanel slot={slot} recent={recent} onAdd={(item) => diary.addFood({ date, slot, ...item })} onClose={() => setOpen(null)} />}
            </section>
          )
        })}
      </div>

      <section className={styles.report} aria-labelledby="report-h">
        <h2 id="report-h" className={hub.cardTitle}>
          {t('diary.report.title')}
        </h2>
        <p className={hub.small}>{t('diary.report.logged', { count: report.daysLogged })}</p>

        <div className={styles.chart} role="img" aria-label={t('diary.report.chartLabel')}>
          <div className={styles.plot}>
            <span className={styles.targetLine} style={{ bottom: `${(tg.kcal / maxKcal) * 100}%` }}>
              <span>{t('diary.report.target', { kcal: tg.kcal.toLocaleString() })}</span>
            </span>
            {report.perDay.map((d) => (
              <span
                key={d.date}
                className={clsx(styles.barFill, !d.logged && styles.barEmpty, d.kcal > tg.kcal * 1.1 && styles.over)}
                style={{ height: `${d.logged ? Math.max(3, (d.kcal / maxKcal) * 100) : 3}%` }}
              />
            ))}
          </div>
          <div className={styles.labels} aria-hidden="true">
            {report.perDay.map((d, i) => (
              <span key={d.date}>{i === 6 ? t('diary.today') : dayName(d.date, { weekday: 'narrow' })}</span>
            ))}
          </div>
        </div>

        {report.daysLogged > 0 && (
          <dl className={hub.stats}>
            <div className={hub.stat}>
              <dt>{t('diary.report.avgKcal')}</dt>
              <dd>{report.average.kcal.toLocaleString()}</dd>
            </div>
            <div className={hub.stat}>
              <dt>{t('diary.report.avgProtein')}</dt>
              <dd>{report.average.protein} g</dd>
            </div>
            <div className={hub.stat}>
              <dt>{t('diary.report.avgSalt')}</dt>
              <dd>{report.average.salt} g</dd>
            </div>
            <div className={hub.stat}>
              <dt>{t('diary.report.sugary')}</dt>
              <dd>{report.sugaryDrinks}</dd>
            </div>
          </dl>
        )}

        {report.topFoods.length > 0 && (
          <p className={hub.small}>
            {t('diary.report.top')} {report.topFoods.map((f) => `${f.name} (${f.count})`).join(', ')}
          </p>
        )}

        <ul className={styles.tips}>
          {report.tips.map((tip) => (
            <li key={tip} className={clsx(styles.tip, tip === 'great' && styles.tipGood)}>
              <Lightbulb size={18} strokeWidth={2} aria-hidden="true" />
              <span>{t(`diary.tips.${tip}`, { salt: tg.saltMax ?? 5, count: report.sugaryDrinks })}</span>
            </li>
          ))}
        </ul>
        {report.tips.some((tip) => ['kcalHigh', 'kcalLow', 'salt', 'sugaryDrinks'].includes(tip)) && (
          <Link to="/care?s=dietitian" className={hub.cardLink}>
            {t('diary.report.dietitian')}
          </Link>
        )}
      </section>
    </div>
  )
}
