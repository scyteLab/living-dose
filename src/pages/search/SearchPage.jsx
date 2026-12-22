import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BookOpen, Bot, ChefHat, Compass, Search, ShoppingBasket, Stethoscope, X } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/search/Search.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { useCatalogVersion } from '@/lib/catalog/catalog'
import { formatPrice } from '@/lib/shop/money'
import { GROUPS, searchAll } from '@/lib/search/globalSearch'

const ICONS = { services: Compass, recipes: ChefHat, articles: BookOpen, products: ShoppingBasket, professionals: Stethoscope }
const PREVIEW = 4
const IDEAS = ['beans', 'blood pressure', 'pregnancy', 'garri', 'dietitian', 'bmi']

function Result({ item }) {
  const { t } = useTranslation()
  const Icon = ICONS[item.group]
  const summary =
    item.group === 'recipes'
      ? t('search.recipeMeta', { kcal: item.kcal, minutes: item.minutes, meal: t(`search.meals.${item.meal}`, item.meal) })
      : item.summary
  return (
    <li>
      <Link to={item.to} className={styles.result}>
        <span className={clsx(styles.icon, styles[`tone_${item.group}`])} aria-hidden="true">
          <Icon size={19} strokeWidth={2.2} />
        </span>
        <span className={styles.body}>
          <span className={styles.name}>{item.title}</span>
          {summary && <span className={styles.summary}>{summary}</span>}
        </span>
        {item.group === 'products' && (
          <span className={styles.side}>
            {formatPrice(item.price)}
            {!item.inStock && <span className={styles.off}>{t('search.outOfStock')}</span>}
          </span>
        )}
      </Link>
    </li>
  )
}

/** One search for the whole app: services, recipes, articles, products and professionals. */
export default function SearchPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('search.title'))
  const { user } = useAuth()
  useCatalogVersion()
  const [params, setParams] = useSearchParams()
  // What's typed lives here (so fast typing never loses letters); the address follows it
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const deferred = useDeferredValue(query)
  const wanted = params.get('in')
  const inputRef = useRef(null)

  const label = (key) => ({ title: t(`search.services.${key}.title`), body: t(`search.services.${key}.body`) })
  const { total, groups } = useMemo(() => searchAll(deferred, label), [deferred, t]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    setParams(p, { replace: true })
  }
  useEffect(() => {
    const id = setTimeout(() => {
      if ((params.get('q') ?? '') !== query) update({ q: query, in: '' })
    }, 250)
    return () => clearTimeout(id)
  }, [query]) // eslint-disable-line react-hooks/exhaustive-deps

  const search = (text) => {
    setQuery(text)
    update({ q: text, in: '' })
  }
  const tab = GROUPS.includes(wanted) && groups[wanted].length ? wanted : 'all'
  const shown = tab === 'all' ? GROUPS.filter((g) => groups[g].length) : [tab]

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('search.title')}</h1>
      <form className={styles.box} role="search" onSubmit={(e) => (e.preventDefault(), inputRef.current?.blur())}>
        <Search size={20} strokeWidth={2.2} aria-hidden="true" />
        <label htmlFor="global-search" className="sr-only">
          {t('search.label')}
        </label>
        <input
          id="global-search"
          ref={inputRef}
          type="search"
          className={styles.input}
          value={query}
          placeholder={t('search.placeholder')}
          autoComplete="off"
          autoFocus
          enterKeyHint="search"
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" className={styles.clear} aria-label={t('search.clear')} onClick={() => (search(''), inputRef.current?.focus())}>
            <X size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </form>

      {!query.trim() && (
        <div className={styles.group}>
          <p className={styles.hint}>{t('search.intro')}</p>
          <div className={styles.chips}>
            {IDEAS.map((idea) => (
              <button key={idea} type="button" className={styles.chip} onClick={() => search(idea)}>
                {idea}
              </button>
            ))}
          </div>
        </div>
      )}

      {query.trim() && (
        <>
          <p className="sr-only" role="status">
            {t('search.count', { count: total })}
          </p>
          {total > 0 && (
            <div className={styles.tabs} role="group" aria-label={t('search.filter')}>
              {['all', ...GROUPS].map((g) => {
                const n = g === 'all' ? total : groups[g].length
                if (g !== 'all' && !n) return null
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={tab === g}
                    className={clsx(styles.tab, tab === g && styles.tabOn)}
                    onClick={() => update({ in: g === 'all' ? '' : g })}
                  >
                    {t(`search.groups.${g}`)} ({n})
                  </button>
                )
              })}
            </div>
          )}

          {shown.map((g) => {
            const list = tab === 'all' ? groups[g].slice(0, PREVIEW) : groups[g]
            return (
              <section key={g} className={styles.group} aria-labelledby={`search-${g}`}>
                <div className={styles.groupHead}>
                  <h2 id={`search-${g}`} className={styles.groupTitle}>
                    {t(`search.groups.${g}`)}
                  </h2>
                  {tab === 'all' && groups[g].length > PREVIEW && (
                    <button type="button" className={styles.more} onClick={() => update({ in: g })}>
                      {t('search.seeAll', { count: groups[g].length })}
                    </button>
                  )}
                </div>
                <ul className={styles.list}>
                  {list.map((item) => (
                    <Result key={`${g}-${item.id}`} item={item} />
                  ))}
                </ul>
              </section>
            )
          })}

          {total === 0 && <p className={styles.hint}>{t('search.none', { query })}</p>}

          {user && (
            <div className={styles.ask}>
              <span>{t('search.askBody')}</span>
              <Button to={`/nutrition/assistant?q=${encodeURIComponent(query)}`} size="sm" variant="outline">
                <Bot size={16} strokeWidth={2.2} aria-hidden="true" /> {t('search.ask')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
