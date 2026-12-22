import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, FileText } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { formatPrice } from '@/lib/shop/money'
import { documentUrl, proApplications, reviewApplication, setProfessionalActive, staffProfessionals } from '@/lib/staff/people'

const DAY_KEYS = ['0', '1', '2', '3', '4', '5', '6']

function Application({ app, staff, onDone }) {
  const { t, i18n } = useTranslation('staff')
  const tc = useTranslation('care').t
  const tp = useTranslation('pro').t
  const [note, setNote] = useState('')
  const [state, setState] = useState(null)
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })
  const decide = async (decision) => {
    if (decision === 'approve' && !window.confirm(t('pros.approveConfirm', { name: app.name }))) return
    setState('saving')
    try {
      await reviewApplication(staff, app, decision, note)
      setState(decision)
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  const openDoc = async () => {
    const url = await documentUrl(app.documentPath).catch(() => null)
    if (url) window.open(url, '_blank', 'noopener')
    else setState('demoDoc')
  }
  return (
    <section className={styles.panel} aria-label={app.name}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <p className={styles.dayTitle}>
            {app.name} · {app.title}
          </p>
          <p className={styles.small}>
            {tc(`specialtyOne.${app.specialty}`)} · {t('pros.years', { count: app.years })} · {app.email} ·{' '}
            {t('pros.submitted', { date: fmt.format(new Date(app.submittedAt)) })}
          </p>
        </div>
        <span className={styles.roleTag}>{t(`pros.states.${app.status}`)}</span>
      </div>
      <dl className={styles.small} style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px', margin: 0 }}>
        <dt>{t('pros.registration')}</dt>
        <dd style={{ margin: 0 }}>
          <strong>{app.registrationBody}</strong> · {app.registrationNumber}
        </dd>
        <dt>{t('pros.languages')}</dt>
        <dd style={{ margin: 0 }}>{app.languages.join(', ')}</dd>
        {app.focus?.length > 0 && (
          <>
            <dt>{t('pros.focus')}</dt>
            <dd style={{ margin: 0 }}>{app.focus.map((f) => tc(`focus.${f}`)).join(', ')}</dd>
          </>
        )}
        <dt>{t('pros.fees')}</dt>
        <dd style={{ margin: 0 }}>
          {Object.entries(app.fees)
            .map(([k, f]) => `${tc(`types.${k}`)} ${formatPrice(f)}`)
            .join(' · ')}
        </dd>
        <dt>{t('pros.hours')}</dt>
        <dd style={{ margin: 0 }}>
          {DAY_KEYS.filter((d) => app.schedule[d])
            .map((d) => `${tp(`apply.days.${d}`)} ${app.schedule[d][0]}:00–${app.schedule[d][1]}:00`)
            .join(' · ')}
        </dd>
        {app.education?.length > 0 && (
          <>
            <dt>{t('pros.education')}</dt>
            <dd style={{ margin: 0 }}>{app.education.join('; ')}</dd>
          </>
        )}
      </dl>
      <p style={{ margin: 0, lineHeight: 1.55 }}>{app.bio}</p>
      <div className={styles.rowActions}>
        <Button size="sm" variant="outline" onClick={openDoc}>
          <FileText size={15} strokeWidth={2.2} aria-hidden="true" /> {t('pros.viewDocument')}
        </Button>
      </div>
      {app.status === 'submitted' ? (
        <>
          <p className={styles.small}>{t('pros.checkFirst')}</p>
          <label className={own.field}>
            <span>{t('pros.note')}</span>
            <input
              className={own.input}
              maxLength={500}
              value={note}
              placeholder={t('pros.notePlaceholder')}
              onChange={(e) => (setNote(e.target.value), setState(null))}
            />
          </label>
          <div className={styles.rowActions}>
            <Button size="sm" onClick={() => decide('approve')} disabled={state === 'saving'}>
              <BadgeCheck size={16} strokeWidth={2.2} aria-hidden="true" /> {t('pros.approve')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => decide('changes')} disabled={state === 'saving'}>
              {t('pros.askChanges')}
            </Button>
            <button type="button" className={styles.danger} onClick={() => decide('reject')} disabled={state === 'saving'}>
              {t('pros.reject')}
            </button>
          </div>
        </>
      ) : (
        app.staffNote && <p className={styles.small}>{t('pros.yourNote', { note: app.staffNote })}</p>
      )}
      {state && state !== 'saving' && (
        <p className={['approve', 'changes', 'reject'].includes(state) ? styles.ok : styles.errorText} role="status">
          {t(`pros.results.${state}`, t('pros.results.error'))}
        </p>
      )}
    </section>
  )
}

/** Staff → Professionals: verify applications, and pause or restore professionals. */
export default function StaffProfessionals() {
  const { t } = useTranslation('staff')
  const tc = useTranslation('care').t
  useDocumentTitle(t('pros.title'))
  const apps = useStaffData(proApplications)
  const pros = useStaffData(staffProfessionals)
  const [showDone, setShowDone] = useState(false)
  const waiting = (apps.data ?? []).filter((a) => a.status === 'submitted')
  const done = (apps.data ?? []).filter((a) => a.status !== 'submitted')
  const refresh = () => {
    apps.refresh()
    pros.refresh()
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('pros.title')}</h1>
      <p className={styles.muted}>{t('pros.intro')}</p>
      <h2 className={styles.dayTitle}>{t('pros.waiting', { count: waiting.length })}</h2>
      {apps.data && waiting.length === 0 && <p className={styles.empty}>{t('pros.noneWaiting')}</p>}
      {waiting.map((a) => (
        <Application key={a.id} app={a} staff={apps.staff} onDone={refresh} />
      ))}
      {done.length > 0 && (
        <button type="button" className={styles.rowLink} style={{ justifySelf: 'start' }} onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
          {showDone ? t('pros.hideReviewed') : t('pros.showReviewed', { count: done.length })}
        </button>
      )}
      {showDone && done.map((a) => <Application key={a.id} app={a} staff={apps.staff} onDone={refresh} />)}

      <h2 className={styles.dayTitle}>{t('pros.listTitle')}</h2>
      {pros.data && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('pros.cols.name')}</th>
                <th scope="col">{t('pros.cols.registration')}</th>
                <th scope="col">{t('pros.cols.consultations')}</th>
                <th scope="col">{t('pros.cols.status')}</th>
              </tr>
            </thead>
            <tbody>
              {pros.data.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.name}
                    <span className={styles.small} style={{ display: 'block' }}>
                      {p.title} · {tc(`specialtyOne.${p.specialty}`)}
                      {p.email && ` · ${p.email}`}
                    </span>
                  </th>
                  <td>
                    {p.registrationNumber ? `${p.registrationBody ?? ''} ${p.registrationNumber}` : <span className={styles.small}>{t('pros.sample')}</span>}
                  </td>
                  <td>{t('pros.consultCounts', { done: p.consultations ?? 0, upcoming: p.upcoming ?? 0 })}</td>
                  <td>
                    {p.active ? t('pros.active') : t('pros.paused')}{' '}
                    <button
                      type="button"
                      className={styles.danger}
                      onClick={async () => {
                        if (p.active && !window.confirm(t('pros.pauseConfirm', { name: p.name }))) return
                        await setProfessionalActive(pros.staff, p.id, !p.active).catch(() => {})
                        pros.refresh()
                      }}
                    >
                      {p.active ? t('pros.pause') : t('pros.restore')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
