import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ChefHat, Droplets, Lock, NotebookPen, Ruler, Salad, Stethoscope, UtensilsCrossed } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/family/Profile.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import useFamilyCare from '@/hooks/useFamilyCare'
import { formatLocale } from '@/i18n'
import { addMeasurement, BANDS, bandFor, checkMeasurement, lastWeek, recipesFor, setDay, SLOTS, trend, WATER_CUPS_MAX } from '@/lib/familyCare/familyCare'

const today = () => new Date().toLocaleDateString('en-CA')
const range = (r) => (Array.isArray(r) ? `${r[0].toLocaleString()}–${r[1].toLocaleString()}` : r)
const CHILD_BANDS = ['baby', 'toddler', 'child', 'preteen', 'teen']

function Today({ record, onChange }) {
  const { t } = useTranslation('family')
  const date = today()
  const day = record.days[date] ?? { meals: {}, water: 0 }
  const week = lastWeek(record, date)
  const dayName = new Intl.DateTimeFormat('en', { weekday: 'narrow' })
  return (
    <section className={styles.card} aria-labelledby="fp-today">
      <h2 id="fp-today" className={styles.cardTitle}>
        <UtensilsCrossed size={18} strokeWidth={2.2} aria-hidden="true" /> {t('person.today')}
      </h2>
      <div className={styles.meals}>
        {SLOTS.map((s) => (
          <label key={s} className={clsx(styles.meal, day.meals?.[s] && styles.mealOn)}>
            <input type="checkbox" checked={Boolean(day.meals?.[s])} onChange={(e) => onChange(setDay(record, date, { meals: { [s]: e.target.checked } }))} />
            {t(`person.slots.${s}`)}
          </label>
        ))}
      </div>
      <div className={styles.water}>
        <Droplets size={18} strokeWidth={2.2} aria-hidden="true" />
        <button
          type="button"
          className={styles.stepper}
          aria-label={t('person.waterLess')}
          onClick={() => onChange(setDay(record, date, { water: day.water - 1 }))}
          disabled={day.water <= 0}
        >
          −
        </button>
        <span className={styles.cups} aria-live="polite">
          {t('person.cups', { count: day.water })}
        </span>
        <button
          type="button"
          className={styles.stepper}
          aria-label={t('person.waterMore')}
          onClick={() => onChange(setDay(record, date, { water: day.water + 1 }))}
          disabled={day.water >= WATER_CUPS_MAX}
        >
          +
        </button>
      </div>
      <p className={styles.meta}>{t('person.weekTitle')}</p>
      <ol className={styles.week}>
        {week.map((d) => (
          <li key={d.date} className={styles.dayCol} aria-label={t('person.weekDay', { date: d.date, meals: d.meals, water: d.water })}>
            <span className={styles.dayBar} aria-hidden="true">
              <span style={{ height: `${(d.meals / SLOTS.length) * 100}%` }} />
            </span>
            <span aria-hidden="true">{dayName.format(new Date(`${d.date}T12:00:00`))}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Guide({ band, member }) {
  const { t } = useTranslation('family')
  const g = BANDS[band]
  return (
    <section className={styles.card} aria-labelledby="fp-guide">
      <h2 id="fp-guide" className={styles.cardTitle}>
        <Salad size={18} strokeWidth={2.2} aria-hidden="true" /> {t('person.guideTitle')}
      </h2>
      <p className={styles.meta}>{t(`person.bands.${band}`)}</p>
      {g.kcal && (
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>{t('person.energy')}</dt>
            <dd>{range(g.kcal)} kcal</dd>
          </div>
          <div className={styles.stat}>
            <dt>{t('person.protein')}</dt>
            <dd>{t('person.proteinValue', { g: g.protein })}</dd>
          </div>
          <div className={styles.stat}>
            <dt>{t('person.water')}</dt>
            <dd>{t('person.cupsRange', { range: range(g.water) })}</dd>
          </div>
        </dl>
      )}
      <ul className={styles.focus}>
        {g.focus.map((f) => (
          <li key={f}>{t(`person.focus.${f}`)}</li>
        ))}
      </ul>
      {member.avoid?.length > 0 && (
        <p className={styles.meta}>{t('person.avoiding', { list: member.avoid.map((a) => t(`person.avoid.${a}`, a)).join(', ') })}</p>
      )}
      <p className={styles.meta}>{t('person.guideNote')}</p>
    </section>
  )
}

function Recipes({ band, member }) {
  const { t } = useTranslation('family')
  const list = recipesFor(band, member.avoid ?? [])
  if (!list.length) return null
  return (
    <section className={styles.card} aria-labelledby="fp-recipes">
      <h2 id="fp-recipes" className={styles.cardTitle}>
        <ChefHat size={18} strokeWidth={2.2} aria-hidden="true" /> {t('person.recipesTitle', { name: member.name })}
      </h2>
      <ul className={styles.recipes}>
        {list.map((r) => (
          <li key={r.id}>
            <Link to={`/learn/recipes/${r.id}`} className={styles.recipe}>
              <strong>{r.name}</strong>
              <span className={styles.meta}>
                {t(`person.slots.${r.meal}`)} · {r.kcal} kcal
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {CHILD_BANDS.includes(band) && <p className={styles.meta}>{t('person.childPortions')}</p>}
    </section>
  )
}

function Growth({ record, band, onChange, lang }) {
  const { t } = useTranslation('family')
  const [form, setForm] = useState({ date: today(), weightKg: '', heightCm: '' })
  const [error, setError] = useState(null)
  const tr = trend(record, band)
  const fmt = new Intl.DateTimeFormat(formatLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' })
  const add = (e) => {
    e.preventDefault()
    const bad = checkMeasurement(form, today())
    if (bad) return setError(bad)
    onChange(addMeasurement(record, form))
    setForm({ date: today(), weightKg: '', heightCm: '' })
    setError(null)
  }
  return (
    <section className={styles.card} aria-labelledby="fp-growth">
      <h2 id="fp-growth" className={styles.cardTitle}>
        <Ruler size={18} strokeWidth={2.2} aria-hidden="true" /> {CHILD_BANDS.includes(band) ? t('person.growthTitle') : t('person.weightTitle')}
      </h2>
      {tr.latest && (
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>{t('person.weight')}</dt>
            <dd>{tr.latest.weightKg} kg</dd>
          </div>
          <div className={styles.stat}>
            <dt>{t('person.change')}</dt>
            <dd>{tr.change === null ? '–' : `${tr.change > 0 ? '+' : ''}${tr.change} kg`}</dd>
          </div>
          <div className={styles.stat}>
            <dt>{t('person.height')}</dt>
            <dd>{tr.latestHeight ? `${tr.latestHeight.heightCm} cm` : '–'}</dd>
          </div>
        </dl>
      )}
      {tr.warning && (
        <div className={styles.warn} role="status">
          <span>{t(`person.warnings.${tr.warning}`)}</span>
          <Button to="/care" size="sm" variant="outline">
            <Stethoscope size={15} strokeWidth={2.2} aria-hidden="true" /> {t('person.bookCare')}
          </Button>
        </div>
      )}
      <form className={styles.form} onSubmit={add} noValidate>
        <label className={styles.field}>
          {t('person.date')}
          <input type="date" className={styles.input} max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        <label className={styles.field}>
          {t('person.weightKg')}
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            className={styles.input}
            value={form.weightKg}
            onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
          />
        </label>
        <label className={styles.field}>
          {t('person.heightCm')}
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            className={styles.input}
            value={form.heightCm}
            onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
          />
        </label>
        <div className={styles.formActions}>
          <Button type="submit" size="sm">
            {t('person.addMeasurement')}
          </Button>
          {error && (
            <span className={styles.error} role="alert">
              {t(`person.errors.${error}`)}
            </span>
          )}
        </div>
      </form>
      {record.measurements.length > 0 && (
        <ul className={styles.history} aria-label={t('person.history')}>
          {record.measurements.slice(0, 6).map((m) => (
            <li key={m.date}>
              <span>{fmt.format(new Date(`${m.date}T12:00:00`))}</span>
              <span>{[m.weightKg != null && `${m.weightKg} kg`, m.heightCm != null && `${m.heightCm} cm`].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.meta}>{CHILD_BANDS.includes(band) ? t('person.growthNote') : t('person.weightNote')}</p>
    </section>
  )
}

function Notes({ record, onChange }) {
  const { t } = useTranslation('family')
  const [notes, setNotes] = useState(record.notes)
  const [birthYear, setBirthYear] = useState(record.birthYear)
  const [saved, setSaved] = useState(false)
  const save = (e) => {
    e.preventDefault()
    const year = String(birthYear).trim()
    onChange({ ...record, notes: notes.slice(0, 2000), birthYear: /^\d{4}$/.test(year) ? year : '' })
    setSaved(true)
  }
  return (
    <section className={styles.card} aria-labelledby="fp-notes">
      <h2 id="fp-notes" className={styles.cardTitle}>
        <NotebookPen size={18} strokeWidth={2.2} aria-hidden="true" /> {t('person.notesTitle')}
      </h2>
      <form className={styles.form} onSubmit={save} style={{ gridTemplateColumns: '1fr' }}>
        <label className={styles.field}>
          {t('person.birthYear')}
          <input
            type="number"
            inputMode="numeric"
            min="1900"
            max={new Date().getFullYear()}
            className={styles.input}
            value={birthYear}
            onChange={(e) => (setBirthYear(e.target.value), setSaved(false))}
          />
          <span className={styles.meta}>{t('person.birthYearHint')}</span>
        </label>
        <label className={styles.field}>
          {t('person.notes')}
          <textarea
            className={clsx(styles.input, styles.textarea)}
            maxLength={2000}
            value={notes}
            placeholder={t('person.notesPlaceholder')}
            onChange={(e) => (setNotes(e.target.value), setSaved(false))}
          />
        </label>
        <div className={styles.formActions}>
          <Button type="submit" size="sm" variant="outline">
            {t('person.save')}
          </Button>
          {saved && (
            <span className={styles.saved} role="status">
              {t('person.saved')}
            </span>
          )}
        </div>
      </form>
    </section>
  )
}

/** /family/people/:memberId: one person the member looks after. */
export default function FamilyPerson() {
  const { t, i18n } = useTranslation('family')
  const ta = useTranslation('account').t
  const { memberId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { members, record, update, remove } = useFamilyCare(user.id)
  const member = members.find((m) => m.id === memberId)
  useDocumentTitle(member ? member.name : t('person.notFound'))

  if (!member)
    return (
      <div className={styles.page}>
        <Link to="/family" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> {t('person.back')}
        </Link>
        <p>{t('person.notFound')}</p>
      </div>
    )

  const rec = record(member.id)
  const band = bandFor(member, rec.birthYear)
  const change = (next) => update(member.id, () => next)
  const adultWithOwnLife = ['parent', 'grandparent', 'partner', 'sibling'].includes(member.relationship) || ['adult', 'older'].includes(member.ageGroup)

  return (
    <div className={styles.page}>
      <Link to="/family" className={styles.back}>
        <ArrowLeft size={15} aria-hidden="true" /> {t('person.back')}
      </Link>
      <header className={styles.hero}>
        <span className={clsx(styles.avatar, styles.avatarLg)} aria-hidden="true">
          {member.name[0]}
        </span>
        <div>
          <h1 className={styles.title}>{member.name}</h1>
          <p className={styles.meta}>
            {ta(`household.relationships.${member.relationship}`)} · {t(`person.bands.${band}`)} · <Link to="/account/household">{t('person.edit')}</Link>
          </p>
        </div>
      </header>

      <div className={styles.grid}>
        <Today record={rec} onChange={change} />
        <Guide band={band} member={member} />
        <Recipes band={band} member={member} />
        <Growth record={rec} band={band} onChange={change} lang={i18n.language} />
        <Notes key={member.id} record={rec} onChange={change} />
      </div>

      <section className={styles.privacy} aria-labelledby="fp-privacy">
        <h2 id="fp-privacy" className={styles.cardTitle}>
          <Lock size={17} strokeWidth={2.2} aria-hidden="true" /> {t('person.privacyTitle')}
        </h2>
        <ul>
          <li>{t('person.privacy.own', { name: member.name })}</li>
          <li>{t('person.privacy.notShared')}</li>
          {member.ageGroup === 'teen' && <li>{t('person.privacy.teen', { name: member.name })}</li>}
          {adultWithOwnLife && <li>{t('person.privacy.adult', { name: member.name })}</li>}
        </ul>
        {adultWithOwnLife && (
          <Link to="/account/family" className={styles.meta}>
            {t('person.privacy.helperLink')}
          </Link>
        )}
        <button
          type="button"
          className={styles.danger}
          onClick={() => {
            if (window.confirm(t('person.removeConfirm', { name: member.name }))) {
              remove(member.id)
              navigate('/family')
            }
          }}
        >
          {t('person.remove', { name: member.name })}
        </button>
      </section>
    </div>
  )
}
