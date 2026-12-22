import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, ClipboardCheck, UserPlus } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { bmiOf, checkResults, flagsFor, REFERRALS, suggestReferral, URGENT } from '@/lib/screening/results'
import { recordResult, roster, saveEvent, staffEvents, walkIn } from '@/lib/screening/service'

const FIELDS = [
  ['systolic', 'mmHg'],
  ['diastolic', 'mmHg'],
  ['sugar', 'mg/dL'],
  ['weightKg', 'kg'],
  ['heightCm', 'cm'],
  ['waistCm', 'cm'],
]

function ResultForm({ eventId, person, onSaved }) {
  const { t } = useTranslation('staff')
  const start = person.results ?? {}
  const [v, setV] = useState({ sugarType: 'random', notes: '', ...Object.fromEntries(Object.entries(start).map(([k, x]) => [k, String(x)])) })
  // Until results are first saved, follow the suggestion; after that, keep what was chosen
  const [referral, setReferral] = useState(person.results ? person.referral : null)
  const [note, setNote] = useState(person.referralNote ?? '')
  const [state, setState] = useState(null)
  const { errors, values } = checkResults(v)
  const flags = useMemo(() => flagsFor(values), [values])
  const suggested = suggestReferral(flags)
  const urgent = flags.some((f) => URGENT.includes(f))
  const chosen = urgent ? 'urgent' : (referral ?? suggested)
  const set = (patch) => (setV((x) => ({ ...x, ...patch })), setState(null))

  const save = async (e) => {
    e.preventDefault()
    if (Object.keys(errors).length) return setState('invalid')
    setState('saving')
    try {
      await recordResult(eventId, person.userId, values, chosen, note)
      setState('saved')
      onSaved()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }

  return (
    <form className={own.settings} onSubmit={save} noValidate style={{ padding: '12px 0' }}>
      {FIELDS.map(([k, unit]) => (
        <label key={k} className={own.field} style={{ flex: '0 1 120px' }}>
          <span>
            {t(`screening.fields.${k}`)} ({unit})
          </span>
          <input
            className={own.input}
            type="number"
            inputMode="decimal"
            step="0.1"
            value={v[k] ?? ''}
            aria-invalid={Boolean(errors[k]) || undefined}
            onChange={(e) => set({ [k]: e.target.value })}
          />
        </label>
      ))}
      <label className={own.field} style={{ flex: '0 1 150px' }}>
        <span>{t('screening.fields.sugarType')}</span>
        <select className={own.input} value={v.sugarType} onChange={(e) => set({ sugarType: e.target.value })}>
          <option value="random">{t('screening.sugarTypes.random')}</option>
          <option value="fasting">{t('screening.sugarTypes.fasting')}</option>
        </select>
      </label>
      <label className={own.field} style={{ flex: '1 1 100%' }}>
        <span>{t('screening.fields.notes')}</span>
        <input className={own.input} maxLength={500} value={v.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      <p className={styles.small} style={{ flexBasis: '100%' }} aria-live="polite">
        {bmiOf(values) != null && `BMI ${bmiOf(values)} · `}
        {flags.length ? flags.map((f) => t(`screening.flagNames.${f}`)).join(' · ') : t('screening.noFlags')}
      </p>
      <label className={own.field} style={{ flex: '0 1 220px' }}>
        <span>{t('screening.fields.referral')}</span>
        <select className={own.input} value={chosen} disabled={urgent} onChange={(e) => setReferral(e.target.value)}>
          {REFERRALS.map((r) => (
            <option key={r} value={r}>
              {t(`screening.referrals.${r}`)}
              {r === suggested ? ` ${t('screening.suggested')}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className={own.field} style={{ flex: '2 1 260px' }}>
        <span>{t('screening.fields.referralNote')}</span>
        <input
          className={own.input}
          maxLength={300}
          value={note}
          placeholder={t('screening.fields.referralNotePlaceholder')}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div style={{ flexBasis: '100%', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button type="submit" size="sm" disabled={state === 'saving'}>
          <ClipboardCheck size={16} strokeWidth={2.2} aria-hidden="true" /> {person.results ? t('screening.update') : t('screening.saveResults')}
        </Button>
        {urgent && <span className={styles.errorText}>{t('screening.urgentNote')}</span>}
        {state === 'saved' && (
          <span className={styles.ok} role="status">
            <Check size={14} strokeWidth={3} aria-hidden="true" /> {t('screening.resultsSaved')}
          </span>
        )}
        {state && !['saving', 'saved'].includes(state) && (
          <span className={styles.errorText} role="alert">
            {t(`screening.errors.${state}`, t('screening.errors.error'))}
          </span>
        )}
      </div>
    </form>
  )
}

function WalkIn({ eventId, onDone }) {
  const { t } = useTranslation('staff')
  const [v, setV] = useState({ firstName: '', email: '' })
  const [state, setState] = useState(null)
  const add = async (e) => {
    e.preventDefault()
    if (!v.firstName.trim()) return setState('name')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) return setState('email')
    setState('saving')
    try {
      const r = await walkIn(eventId, v.email, v.firstName)
      setState(r.created ? (r.emailed ? 'createdEmailed' : 'created') : 'existing')
      setV({ firstName: '', email: '' })
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <form className={clsx(styles.panel, own.settings)} onSubmit={add} noValidate>
      <h2 className={styles.dayTitle} style={{ flexBasis: '100%' }}>
        {t('screening.walkInTitle')}
      </h2>
      <p className={styles.small} style={{ flexBasis: '100%' }}>
        {t('screening.walkInIntro')}
      </p>
      <label className={own.field} style={{ flex: '1 1 180px' }}>
        <span>{t('screening.fields.firstName')}</span>
        <input className={own.input} value={v.firstName} maxLength={40} onChange={(e) => (setV({ ...v, firstName: e.target.value }), setState(null))} />
      </label>
      <label className={own.field} style={{ flex: '2 1 240px' }}>
        <span>{t('screening.fields.email')}</span>
        <input className={own.input} type="email" value={v.email} onChange={(e) => (setV({ ...v, email: e.target.value }), setState(null))} />
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={state === 'saving'}>
        <UserPlus size={16} strokeWidth={2.2} aria-hidden="true" /> {t('screening.addWalkIn')}
      </Button>
      {state && state !== 'saving' && (
        <span className={['created', 'createdEmailed', 'existing'].includes(state) ? styles.ok : styles.errorText} role="status">
          {t(`screening.walkInStates.${state}`, t('screening.errors.error'))}
        </span>
      )}
    </form>
  )
}

/** Staff → Clinic days → one day: the list of people, walk-ins and recording results. */
export default function StaffScreeningDay() {
  const { t } = useTranslation('staff')
  const { eventId } = useParams()
  const loadPeople = useCallback(() => roster(eventId), [eventId])
  const { data: people, error, refresh } = useStaffData(loadPeople)
  const { data: events, refresh: refreshEvents } = useStaffData(staffEvents)
  const event = events?.find((e) => e.id === eventId)
  useDocumentTitle(event?.title ?? t('screening.title'))
  const [open, setOpen] = useState(null)
  const [filter, setFilter] = useState('')

  const shown = (people ?? []).filter((p) => !filter || `${p.name} ${p.email}`.toLowerCase().includes(filter.toLowerCase()))
  const done = (people ?? []).filter((p) => p.results).length

  return (
    <div className={styles.page}>
      <Link to="/staff/screenings" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" /> {t('screening.back')}
      </Link>
      <h1 className={styles.title}>{event?.title ?? '…'}</h1>
      {event && (
        <p className={styles.muted}>
          {event.date}, {event.starts}–{event.ends} · {event.place} · {t('screening.progress', { done, total: people?.length ?? 0 })}
        </p>
      )}
      {event && event.status !== 'cancelled' && (
        <div className={styles.rowActions}>
          {['open', 'closed'].map((s) =>
            s === event.status ? null : (
              <Button
                key={s}
                size="sm"
                variant="outline"
                onClick={async () => {
                  await saveEvent({ ...event, status: s }).catch(() => {})
                  refreshEvents()
                }}
              >
                {t(`screening.setStatus.${s}`)}
              </Button>
            ),
          )}
          <button
            type="button"
            className={styles.danger}
            onClick={async () => {
              if (!window.confirm(t('screening.cancelConfirm'))) return
              await saveEvent({ ...event, status: 'cancelled' }).catch(() => {})
              refreshEvents()
            }}
          >
            {t('screening.cancelDay')}
          </button>
        </div>
      )}
      <WalkIn eventId={eventId} onDone={refresh} />
      {error && <p className={styles.empty}>{t('loadError')}</p>}
      {people?.length > 0 && (
        <input
          className={own.input}
          style={{ maxWidth: 360 }}
          type="search"
          placeholder={t('screening.find')}
          aria-label={t('screening.find')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      {people?.length === 0 && <p className={styles.empty}>{t('screening.nobody')}</p>}
      <ul className={styles.list} style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 10 }}>
        {shown.map((p) => (
          <li key={p.userId} className={styles.panel}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <strong>{p.name || p.email}</strong> {p.walkIn && <span className={styles.small}>· {t('screening.walkIn')}</span>}
                <span className={styles.small} style={{ display: 'block' }}>
                  {p.email}
                  {p.results && ` · ${(p.flags ?? []).length ? (p.flags ?? []).map((f) => t(`screening.flagNames.${f}`)).join(', ') : t('screening.noFlags')}`}
                  {p.results && p.referral !== 'none' && ` · ${t(`screening.referrals.${p.referral}`)}`}
                </span>
              </div>
              <Button
                size="sm"
                variant={p.results ? 'outline' : 'primary'}
                onClick={() => setOpen(open === p.userId ? null : p.userId)}
                aria-expanded={open === p.userId}
              >
                {open === p.userId ? t('screening.close') : p.results ? t('screening.edit') : t('screening.record')}
              </Button>
            </div>
            {open === p.userId && (
              <ResultForm
                eventId={eventId}
                person={p}
                onSaved={() => {
                  refresh()
                  refreshEvents()
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <p className={styles.small}>{t('screening.privacy')}</p>
    </div>
  )
}
