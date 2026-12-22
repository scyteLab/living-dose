import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Send } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/professionals/Apply.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { CONSULT_TYPES, LANGUAGES, SPECIALTIES } from '@/data/professionals'
import { professionalFor } from '@/lib/pro/access'
import { blankApplication, checkApplication, checkDocument, DAYS, FOCUS, formFrom, myApplication, submitApplication, uploadDocument } from '@/lib/pro/apply'

const HOURS = Array.from({ length: 19 }, (_, i) => i + 5)
const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`

function Chips({ options, value, onChange, label, max }) {
  return (
    <div className={styles.chips} role="group" aria-label={label}>
      {options.map(({ id, text }) => {
        const on = value.includes(id)
        return (
          <label key={id} className={clsx(styles.chip, on && styles.chipOn)}>
            <input
              type="checkbox"
              checked={on}
              disabled={!on && max && value.length >= max}
              onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((x) => x !== id))}
            />
            {text}
          </label>
        )
      })}
    </div>
  )
}

function Status({ app, onEdit }) {
  const { t } = useTranslation('pro')
  if (app.status === 'submitted')
    return (
      <div className={styles.status} role="status">
        <strong>{t('apply.status.submittedTitle')}</strong>
        <span>{t('apply.status.submittedBody')}</span>
      </div>
    )
  if (app.status === 'approved')
    return (
      <div className={clsx(styles.status, styles.statusOk)}>
        <strong>{t('apply.status.approvedTitle')}</strong>
        <span>{t('apply.status.approvedBody')}</span>
        <Button to="/pro" size="sm">
          {t('apply.openPortal')}
        </Button>
      </div>
    )
  return (
    <div className={clsx(styles.status, styles.statusChanges)}>
      <strong>{t(`apply.status.${app.status}Title`)}</strong>
      {app.staffNote && <span>{t('apply.status.note', { note: app.staffNote })}</span>}
      <Button size="sm" onClick={onEdit}>
        {t(app.status === 'changes' ? 'apply.fixAndResend' : 'apply.applyAgain')}
      </Button>
    </div>
  )
}

/** /professionals/apply: dietitians, doctors, psychologists and coaches apply to join Living Dose. */
export default function ProApplyPage() {
  const { t } = useTranslation('pro')
  const tc = useTranslation('care').t
  useDocumentTitle(t('apply.title'))
  const { user, firstName } = useAuth()
  const [app, setApp] = useState(undefined)
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState(() => blankApplication(firstName ?? ''))
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const isPro = professionalFor(user)

  useEffect(() => {
    myApplication(user.id)
      .then((a) => setApp(a ?? null))
      .catch(() => setApp(null))
  }, [user.id])

  const set = (patch) => {
    setV((x) => ({ ...x, ...patch }))
    setProblem(null)
    // Clear the message for anything just changed
    setErrors((e) => {
      const next = { ...e }
      for (const k of Object.keys(patch)) delete next[k === 'documentPath' ? 'document' : k]
      if ('schedule' in patch) delete next.schedule
      return next
    })
  }
  const err = (k) => (errors[k] ? <span className={styles.error}>{t(`apply.errors.${errors[k]}`)}</span> : null)

  const pickFile = async (file) => {
    const bad = checkDocument(file)
    if (bad) return setErrors((e) => ({ ...e, document: bad }))
    setBusy(true)
    try {
      const path = await uploadDocument(user.id, file)
      set({ documentPath: path, documentName: file.name })
      setErrors((e) => ({ ...e, document: undefined }))
    } catch {
      setErrors((e) => ({ ...e, document: 'upload' }))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = checkApplication(v)
    setErrors(found)
    if (Object.keys(found).length) {
      setProblem('fix')
      return
    }
    setBusy(true)
    try {
      await submitApplication(user.id, v, user.email)
      setApp(await myApplication(user.id))
      setEditing(false)
      window.scrollTo({ top: 0 })
    } catch (err2) {
      setProblem(err2.kind ?? 'failed')
    } finally {
      setBusy(false)
    }
  }

  if (app === undefined) return <div className={styles.page} role="status" aria-label={t('apply.loading')} />

  const showForm = !isPro && (app === null || editing)
  const setDay = (d, on) => {
    const next = { ...v.schedule }
    if (on) next[d] = next[d] ?? [9, 17]
    else delete next[d]
    set({ schedule: next })
  }

  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>{t('apply.title')}</h1>
        <p className={styles.lead}>{t('apply.lead')}</p>
      </header>

      {isPro && (
        <div className={clsx(styles.status, styles.statusOk)}>
          <strong>{t('apply.alreadyPro', { name: isPro.name })}</strong>
          <Button to="/pro" size="sm">
            {t('apply.openPortal')}
          </Button>
        </div>
      )}
      {!isPro && app && !editing && (
        <Status
          app={app}
          onEdit={() => {
            setV(formFrom(app))
            setEditing(true)
          }}
        />
      )}

      {showForm && (
        <>
          <ol className={styles.steps}>
            <li>{t('apply.steps.form')}</li>
            <li>{t('apply.steps.check')}</li>
            <li>{t('apply.steps.live')}</li>
          </ol>
          <form className={styles.page} style={{ padding: 0, width: '100%' }} onSubmit={submit} noValidate>
            <section className={styles.card} aria-labelledby="ap-about">
              <h2 id="ap-about" className={styles.h2}>
                {t('apply.sections.about')}
              </h2>
              <div className={styles.row}>
                <label className={styles.field}>
                  {t('apply.fields.name')}
                  <input
                    className={styles.input}
                    value={v.name}
                    maxLength={80}
                    aria-invalid={Boolean(errors.name)}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                  <span className={styles.hint}>{t('apply.hints.name')}</span>
                  {err('name')}
                </label>
                <label className={styles.field}>
                  {t('apply.fields.title')}
                  <input
                    className={styles.input}
                    value={v.title}
                    maxLength={80}
                    placeholder={t('apply.hints.titlePlaceholder')}
                    aria-invalid={Boolean(errors.title)}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                  {err('title')}
                </label>
              </div>
              <div className={styles.row}>
                <label className={styles.field}>
                  {t('apply.fields.specialty')}
                  <select className={styles.input} value={v.specialty} onChange={(e) => set({ specialty: e.target.value })}>
                    {SPECIALTIES.map((s) => (
                      <option key={s} value={s}>
                        {tc(`specialtyOne.${s}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  {t('apply.fields.years')}
                  <input
                    className={styles.input}
                    type="number"
                    min="0"
                    max="60"
                    value={v.years}
                    aria-invalid={Boolean(errors.years)}
                    onChange={(e) => set({ years: e.target.value })}
                  />
                  {err('years')}
                </label>
              </div>
              <div className={styles.field}>
                {t('apply.fields.languages')}
                <Chips
                  label={t('apply.fields.languages')}
                  options={LANGUAGES.map((l) => ({ id: l, text: l }))}
                  value={v.languages}
                  onChange={(languages) => set({ languages })}
                />
                {err('languages')}
              </div>
              <div className={styles.field}>
                {t('apply.fields.focus')}
                <span className={styles.hint}>{t('apply.hints.focus')}</span>
                <Chips
                  label={t('apply.fields.focus')}
                  max={6}
                  options={FOCUS.map((f) => ({ id: f, text: tc(`focus.${f}`) }))}
                  value={v.focus}
                  onChange={(focus) => set({ focus })}
                />
              </div>
              <label className={styles.field}>
                {t('apply.fields.bio')}
                <textarea
                  className={clsx(styles.input, styles.textarea)}
                  maxLength={600}
                  value={v.bio}
                  placeholder={t('apply.hints.bioPlaceholder')}
                  aria-invalid={Boolean(errors.bio)}
                  onChange={(e) => set({ bio: e.target.value })}
                />
                <span className={styles.hint}>{t('apply.hints.bio', { count: v.bio.trim().length })}</span>
                {err('bio')}
              </label>
              <label className={styles.field}>
                {t('apply.fields.education')}
                <textarea
                  className={clsx(styles.input, styles.textarea)}
                  value={v.education}
                  placeholder={'BSc Human Nutrition and Dietetics\nMSc Clinical Nutrition'}
                  onChange={(e) => set({ education: e.target.value })}
                />
                <span className={styles.hint}>{t('apply.hints.education')}</span>
              </label>
            </section>

            <section className={styles.card} aria-labelledby="ap-reg">
              <h2 id="ap-reg" className={styles.h2}>
                {t('apply.sections.registration')}
              </h2>
              <p className={styles.hint}>{t('apply.hints.registration')}</p>
              <div className={styles.row}>
                <label className={styles.field}>
                  {t('apply.fields.registrationBody')}
                  <input
                    className={styles.input}
                    value={v.registrationBody}
                    maxLength={120}
                    placeholder={t('apply.hints.bodyPlaceholder')}
                    aria-invalid={Boolean(errors.registrationBody)}
                    onChange={(e) => set({ registrationBody: e.target.value })}
                  />
                  {err('registrationBody')}
                </label>
                <label className={styles.field}>
                  {t('apply.fields.registrationNumber')}
                  <input
                    className={styles.input}
                    value={v.registrationNumber}
                    maxLength={40}
                    aria-invalid={Boolean(errors.registrationNumber)}
                    onChange={(e) => set({ registrationNumber: e.target.value })}
                  />
                  {err('registrationNumber')}
                </label>
              </div>
              <label className={styles.field}>
                {t('apply.fields.document')}
                <input
                  className={styles.file}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => pickFile(e.target.files?.[0])}
                  disabled={busy}
                />
                <span className={styles.hint}>{v.documentName ? t('apply.hints.documentDone', { name: v.documentName }) : t('apply.hints.document')}</span>
                {err('document')}
              </label>
            </section>

            <section className={styles.card} aria-labelledby="ap-consult">
              <h2 id="ap-consult" className={styles.h2}>
                {t('apply.sections.consultations')}
              </h2>
              <div className={styles.field}>
                {t('apply.fields.types')}
                <Chips
                  label={t('apply.fields.types')}
                  options={CONSULT_TYPES.map((x) => ({ id: x, text: tc(`types.${x}`) }))}
                  value={v.types}
                  onChange={(types) => set({ types })}
                />
                {err('types')}
              </div>
              <div className={styles.row}>
                {CONSULT_TYPES.filter((x) => v.types.includes(x)).map((x) => (
                  <label key={x} className={styles.field}>
                    {t('apply.fields.fee', { type: tc(`types.${x}`) })}
                    <input
                      className={styles.input}
                      type="number"
                      min="1000"
                      step="500"
                      inputMode="numeric"
                      value={v.fees[x] ?? ''}
                      aria-invalid={Boolean(errors.fees)}
                      onChange={(e) => set({ fees: { ...v.fees, [x]: e.target.value } })}
                    />
                  </label>
                ))}
              </div>
              <span className={styles.hint}>{t('apply.hints.fees')}</span>
              {err('fees')}
              <div className={styles.field}>
                {t('apply.fields.schedule')}
                <span className={styles.hint}>{t('apply.hints.schedule')}</span>
                <div className={styles.days}>
                  {DAYS.map((d) => {
                    const hours = v.schedule[d]
                    return (
                      <div key={d} className={styles.day}>
                        <label className={clsx(styles.chip, hours && styles.chipOn)}>
                          <input type="checkbox" checked={Boolean(hours)} onChange={(e) => setDay(d, e.target.checked)} />
                          {t(`apply.days.${d}`)}
                        </label>
                        {hours && (
                          <>
                            <select
                              className={styles.input}
                              aria-label={t('apply.from', { day: t(`apply.days.${d}`) })}
                              value={hours[0]}
                              onChange={(e) => set({ schedule: { ...v.schedule, [d]: [Number(e.target.value), hours[1]] } })}
                            >
                              {HOURS.slice(0, -1).map((h) => (
                                <option key={h} value={h}>
                                  {hourLabel(h)}
                                </option>
                              ))}
                            </select>
                            <select
                              className={styles.input}
                              aria-label={t('apply.to', { day: t(`apply.days.${d}`) })}
                              value={hours[1]}
                              onChange={(e) => set({ schedule: { ...v.schedule, [d]: [hours[0], Number(e.target.value)] } })}
                            >
                              {HOURS.slice(1).map((h) => (
                                <option key={h} value={h}>
                                  {hourLabel(h)}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
                {err('schedule')}
              </div>
            </section>

            <section className={styles.card}>
              <label className={styles.consent}>
                <input type="checkbox" checked={v.consent} onChange={(e) => set({ consent: e.target.checked })} />
                <span>{t('apply.consent')}</span>
              </label>
              {err('consent')}
              <div>
                <Button type="submit" disabled={busy}>
                  <Send size={17} strokeWidth={2.2} aria-hidden="true" /> {t('apply.submit')}
                </Button>
              </div>
              {problem && (
                <p className={styles.error} role="alert">
                  {t(`apply.problems.${problem}`, t('apply.problems.failed'))}
                </p>
              )}
            </section>
          </form>
        </>
      )}
      {!showForm && !isPro && app?.status === 'submitted' && (
        <p className={styles.hint}>
          <CheckCircle2 size={14} aria-hidden="true" /> {t('apply.whatNext')}
        </p>
      )}
    </div>
  )
}
