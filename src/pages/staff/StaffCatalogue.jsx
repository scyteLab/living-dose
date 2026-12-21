import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Info, Search } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { CATEGORIES } from '@/data/products'
import { useCatalogVersion } from '@/lib/catalog/catalog'
import { adminProducts, currentSettings, saveProduct, saveSettings } from '@/lib/staff/catalogAdmin'
import { formatPrice } from '@/lib/shop/money'

const FILTERS = ['all', ...CATEGORIES, 'outOfStock', 'hidden']
const toInt = (v) => (v === '' ? NaN : Number(v))

function DeliverySettings({ staff }) {
  const { t } = useTranslation('staff')
  const [v, setV] = useState(() => currentSettings())
  const [state, setState] = useState(null)
  const save = async (e) => {
    e.preventDefault()
    setState('saving')
    try {
      await saveSettings(staff, { deliveryFee: toInt(v.deliveryFee), freeDeliveryFrom: toInt(v.freeDeliveryFrom) })
      setState('saved')
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <form className={clsx(styles.panel, own.settings)} onSubmit={save}>
      <h2 className={styles.dayTitle}>{t('catalogue.delivery')}</h2>
      <label className={own.field}>
        <span>{t('catalogue.deliveryFee')}</span>
        <span className={own.money}>
          ₦
          <input type="number" min="0" step="50" value={v.deliveryFee} onChange={(e) => (setV({ ...v, deliveryFee: e.target.value }), setState(null))} />
        </span>
      </label>
      <label className={own.field}>
        <span>{t('catalogue.freeFrom')}</span>
        <span className={own.money}>
          ₦
          <input
            type="number"
            min="0"
            step="500"
            value={v.freeDeliveryFrom}
            onChange={(e) => (setV({ ...v, freeDeliveryFrom: e.target.value }), setState(null))}
          />
        </span>
      </label>
      <Button type="submit" size="sm" disabled={state === 'saving'}>
        {t('catalogue.save')}
      </Button>
      {state === 'saved' && (
        <span className={styles.ok} role="status">
          <Check size={14} strokeWidth={3} aria-hidden="true" /> {t('catalogue.saved')}
        </span>
      )}
      {state && !['saved', 'saving'].includes(state) && (
        <span className={styles.errorText} role="alert">
          {t(`catalogue.errors.${state}`, t('catalogue.errors.error'))}
        </span>
      )}
    </form>
  )
}

function ProductRow({ product, staff }) {
  const { t } = useTranslation('staff')
  const ts = useTranslation('shop').t
  const [v, setV] = useState({ name: product.name, unit: product.unit, price: String(product.price), available: product.available, hidden: product.hidden })
  const [state, setState] = useState(null)
  const set = (k, val) => {
    setV((x) => ({ ...x, [k]: val }))
    setState(null)
  }
  const dirty =
    v.name !== product.name || v.unit !== product.unit || toInt(v.price) !== product.price || v.available !== product.available || v.hidden !== product.hidden

  const save = async () => {
    setState('saving')
    try {
      await saveProduct(staff, product, { name: v.name, unit: v.unit, price: toInt(v.price), available: v.available, hidden: v.hidden })
      setState('saved')
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }

  return (
    <tr className={clsx(v.hidden && own.rowHidden)}>
      <td>
        <input className={own.input} aria-label={t('catalogue.cols.name')} value={v.name} maxLength={80} onChange={(e) => set('name', e.target.value)} />
        <span className={own.meta}>
          {ts(`categories.${product.category}`)}
          {product.recipes > 0 && ` · ${t('catalogue.packRecipes', { count: product.recipes })}`}
        </span>
      </td>
      <td>
        <input className={own.input} aria-label={t('catalogue.cols.unit')} value={v.unit} maxLength={60} onChange={(e) => set('unit', e.target.value)} />
      </td>
      <td>
        <span className={own.money}>
          ₦
          <input type="number" min="0" step="50" aria-label={t('catalogue.cols.price')} value={v.price} onChange={(e) => set('price', e.target.value)} />
        </span>
        {product.codePrice !== toInt(v.price) && <span className={own.meta}>{t('catalogue.was', { price: formatPrice(product.codePrice) })}</span>}
      </td>
      <td>
        <label className={own.switch}>
          <input type="checkbox" checked={v.available} disabled={v.hidden} onChange={(e) => set('available', e.target.checked)} />
          <span>{v.available ? t('catalogue.inStock') : t('catalogue.outOfStock')}</span>
        </label>
      </td>
      <td>
        <label className={own.switch}>
          <input type="checkbox" checked={!v.hidden} onChange={(e) => set('hidden', !e.target.checked)} />
          <span>{v.hidden ? t('catalogue.hiddenLabel') : t('catalogue.shown')}</span>
        </label>
      </td>
      <td className={own.actions}>
        <Button size="sm" onClick={save} disabled={!dirty || state === 'saving'}>
          {t('catalogue.save')}
        </Button>
        {state === 'saved' && (
          <span className={styles.ok} role="status">
            <Check size={14} strokeWidth={3} aria-label={t('catalogue.saved')} />
          </span>
        )}
        {state && !['saved', 'saving'].includes(state) && (
          <span className={styles.errorText} role="alert">
            {t(`catalogue.errors.${state}`, t('catalogue.errors.error'))}
          </span>
        )}
      </td>
    </tr>
  )
}

/** Staff → Shop catalogue: prices, sizes, stock and delivery fees, without code. */
export default function StaffCatalogue() {
  const { t } = useTranslation('staff')
  const ts = useTranslation('shop').t
  useDocumentTitle(t('catalogue.title'))
  const version = useCatalogVersion()
  const { firstName, user } = useAuth()
  const staff = { name: firstName || user?.email || 'Staff' }
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const products = useMemo(() => adminProducts(), [version]) // eslint-disable-line react-hooks/exhaustive-deps

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = products.filter(
    (p) =>
      words.every((w) => `${p.name} ${p.id} ${p.unit}`.toLowerCase().includes(w)) &&
      (filter === 'all' || p.category === filter || (filter === 'outOfStock' && !p.available && !p.hidden) || (filter === 'hidden' && p.hidden)),
  )
  const counts = { outOfStock: products.filter((p) => !p.available && !p.hidden).length, hidden: products.filter((p) => p.hidden).length }

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <h1 className={styles.title}>{t('catalogue.title')}</h1>
        <div className={styles.search}>
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <label htmlFor="cat-search" className="sr-only">
            {t('catalogue.search')}
          </label>
          <input id="cat-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('catalogue.search')} />
        </div>
      </div>
      <p className={styles.muted}>{t('catalogue.intro')}</p>

      <DeliverySettings key={`settings-${version}`} staff={staff} />

      <div className={styles.filters} role="group" aria-label={t('catalogue.filter')}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            className={clsx(styles.filter, filter === f && styles.filterOn)}
            onClick={() => setFilter(f)}
          >
            {f === 'all'
              ? t('catalogue.all', { count: products.length })
              : CATEGORIES.includes(f)
                ? ts(`categories.${f}`)
                : t(`catalogue.${f}Filter`, { count: counts[f] })}
          </button>
        ))}
      </div>

      <div className={styles.tableWrap}>
        <table className={clsx(styles.table, own.table)}>
          <thead>
            <tr>
              <th scope="col">{t('catalogue.cols.name')}</th>
              <th scope="col">{t('catalogue.cols.unit')}</th>
              <th scope="col">{t('catalogue.cols.price')}</th>
              <th scope="col">{t('catalogue.cols.stock')}</th>
              <th scope="col">{t('catalogue.cols.shop')}</th>
              <th scope="col">
                <span className="sr-only">{t('catalogue.save')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <ProductRow key={`${p.id}-${version}`} product={p} staff={staff} />
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && <p className={styles.empty}>{t('catalogue.none')}</p>}

      <p className={styles.guide}>
        <Info size={18} strokeWidth={2} aria-hidden="true" />
        {t('catalogue.note')}
      </p>
    </div>
  )
}
