import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import clsx from 'clsx'
import { foodName, matchFoods, suggestFoods } from '@/lib/mealPlan/foods'
import styles from './FoodPicker.module.css'

/**
 * Type a food ("eba", "tomatoes", "titus"), pick from suggestions, and see the chosen
 * foods as removable chips. Text that matches nothing goes to `onUnknown`.
 */
export default function FoodPicker({ label, help, placeholder, selected, custom = [], onAdd, onRemove, onUnknown, onRemoveCustom, customNote, tone = 'leaf' }) {
  const { t } = useTranslation('plan')
  const id = useId()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [message, setMessage] = useState(null)
  const options = text.trim().length >= 2 ? suggestFoods(text, selected) : []
  const open = options.length > 0

  const add = (ids) => {
    const fresh = ids.filter((x) => !selected.includes(x))
    if (fresh.length) onAdd(fresh)
    setText('')
    setActive(0)
    setMessage(fresh.length > 1 ? t('food.addedMany', { list: fresh.map(foodName).join(', ') }) : null)
  }
  const submit = () => {
    const words = text.trim()
    if (!words) return
    if (open) return add([options[active].id])
    const ids = matchFoods(words)
    if (ids.length) return add(ids)
    onUnknown?.(words)
    setMessage(onUnknown ? null : t('food.noMatch', { food: words }))
    setText('')
  }
  const onKey = (e) => {
    if (e.key === 'ArrowDown' && open) (e.preventDefault(), setActive((a) => (a + 1) % options.length))
    else if (e.key === 'ArrowUp' && open) (e.preventDefault(), setActive((a) => (a - 1 + options.length) % options.length))
    else if (e.key === 'Enter') (e.preventDefault(), submit())
    else if (e.key === 'Escape') setText('')
  }

  return (
    <div className={styles.picker}>
      <label htmlFor={`${id}-input`} className={styles.label}>
        {label}
      </label>
      {help && <p className={styles.help}>{help}</p>}
      <div className={styles.inputRow}>
        <div className={styles.combo}>
          <input
            id={`${id}-input`}
            className={styles.input}
            value={text}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
            onChange={(e) => {
              setText(e.target.value)
              setActive(0)
              setMessage(null)
            }}
            onKeyDown={onKey}
          />
          {open && (
            <ul id={`${id}-list`} role="listbox" className={styles.list} aria-label={label}>
              {options.map((o, i) => (
                <li
                  key={o.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={clsx(styles.option, i === active && styles.optionOn)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    add([o.id])
                  }}
                >
                  {o.name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className={styles.addBtn} onClick={submit} disabled={!text.trim()}>
          <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
          {t('food.add')}
        </button>
      </div>
      {message && (
        <p className={styles.message} role="status">
          {message}
        </p>
      )}
      {(selected.length > 0 || custom.length > 0) && (
        <ul className={styles.chips} aria-label={label}>
          {selected.map((x) => (
            <li key={x} className={clsx(styles.chip, styles[tone])}>
              {foodName(x)}
              <button type="button" onClick={() => onRemove(x)} aria-label={t('food.remove', { food: foodName(x) })}>
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </li>
          ))}
          {custom.map((x) => (
            <li key={`c-${x}`} className={clsx(styles.chip, styles.custom)} title={customNote}>
              {x}
              <button type="button" onClick={() => onRemoveCustom(x)} aria-label={t('food.remove', { food: x })}>
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {custom.length > 0 && customNote && <p className={styles.help}>{customNote}</p>}
    </div>
  )
}
