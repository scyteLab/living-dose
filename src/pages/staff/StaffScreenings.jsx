import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarPlus, Check } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { staffOrganisations } from '@/lib/org/wellness'
import { lagosToday } from '@/lib/screening/results'
import { checkEvent, saveEvent, staffEvents, staffRequests, updateRequest } from '@/lib/screening/service'

const BLANK = { title: '', place: '', area: '', date: '', starts: '09:00', ends: '15:00', capacity: '', orgId: '', private: false }

function EventForm({ prefill, onDone }) {
  const { t } = useTranslation('staff')
  const [v, setV] = useState({ ...BLANK, ...prefill })
  const [orgs, setOrgs] = useState([])
  const [state, setState] = useState(null)
  useEffect(() => {
    staffOrganisations()
      .then(setOrgs)
      .catch(() => setOrgs([]))
  }, [])
  const set = (patch) => (setV((x) => ({ ...x, ...patch })), setState(null))
  const save = async (e) => {
    e.preventDefault()
    const bad = checkEvent(v)
    if (bad) return setState(bad)
    setState('saving')
    try {
      const id = await saveEvent(v)
      setState('saved')
      setV(BLANK)
      onDone(id)
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <form className={clsx(styles.panel, own.settings)} onSubmit={save} noValidate id="new-clinic-day">
      <h2 className={styles.dayTitle} style={{ flexBasis: '100%' }}>
        {t('screening.new')}
      </h2>
      <label className={own.field} style={{ flex: '2 1 240px' }}>
        <span>{t('screening.fields.title')}</span>
        <input
          className={own.input}
          value={v.title}
          maxLength={100}
          placeholder={t('screening.fields.titlePlaceholder')}
          onChange={(e) => set({ title: e.target.value })}
        />
      </label>
      <label className={own.field} style={{ flex: '2 1 240px' }}>
        <span>{t('screening.fields.place')}</span>
        <input className={own.input} value={v.place} maxLength={200} onChange={(e) => set({ place: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '1 1 160px' }}>
        <span>{t('screening.fields.area')}</span>
        <input className={own.input} value={v.area} maxLength={80} onChange={(e) => set({ area: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '0 1 170px' }}>
        <span>{t('screening.fields.date')}</span>
        <input className={own.input} type="date" min={lagosToday()} value={v.date} onChange={(e) => set({ date: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '0 1 120px' }}>
        <span>{t('screening.fields.starts')}</span>
        <input className={own.input} type="time" value={v.starts} onChange={(e) => set({ starts: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '0 1 120px' }}>
        <span>{t('screening.fields.ends')}</span>
        <input className={own.input} type="time" value={v.ends} onChange={(e) => set({ ends: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '0 1 130px' }}>
        <span>{t('screening.fields.capacity')}</span>
        <input className={own.input} type="number" min="1" value={v.capacity} onChange={(e) => set({ capacity: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '1 1 220px' }}>
        <span>{t('screening.fields.sponsor')}</span>
        <select className={own.input} value={v.orgId} onChange={(e) => set({ orgId: e.target.value, private: e.target.value ? v.private : false })}>
          <option value="">{t('screening.fields.noSponsor')}</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      {v.orgId && (
        <label className={own.check}>
          <input type="checkbox" checked={v.private} onChange={(e) => set({ private: e.target.checked })} /> {t('screening.fields.private')}
        </label>
      )}
      <div style={{ flexBasis: '100%', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button type="submit" size="sm" disabled={state === 'saving'}>
          <CalendarPlus size={16} strokeWidth={2.2} aria-hidden="true" /> {t('screening.create')}
        </Button>
        {state === 'saved' && (
          <span className={styles.ok} role="status">
            <Check size={14} strokeWidth={3} aria-hidden="true" /> {t('screening.saved')}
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

function Requests({ onSchedule, version }) {
  const { t, i18n } = useTranslation('staff')
  const [list, setList] = useState(null)
  const load = useCallback(() => {
    staffRequests()
      .then(setList)
      .catch(() => setList([]))
  }, [])
  useEffect(load, [load, version])
  if (!list?.length) return null
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <section className={styles.panel} aria-labelledby="scr-requests">
      <h2 id="scr-requests" className={styles.dayTitle}>
        {t('screening.requestsTitle')}
      </h2>
      <ul className={styles.history}>
        {list.map((r) => (
          <li key={r.id}>
            <strong>{r.orgName}</strong> · {fmt.format(new Date(`${r.date}T12:00:00`))} · {r.place} · {t('screening.people', { count: r.headcount })} ·{' '}
            {r.tests.map((x) => t(`screening.tests.${x}`, x)).join(', ')}
            {r.notes && <span className={styles.small}> · “{r.notes}”</span>}
            <span className={styles.small}> · {t(`screening.requestStates.${r.status}`)}</span>
            {r.status === 'new' && (
              <span style={{ display: 'inline-flex', gap: 10, marginLeft: 10 }}>
                <button type="button" className={styles.rowLink} onClick={() => onSchedule(r, load)}>
                  {t('screening.schedule')}
                </button>
                <button
                  type="button"
                  className={styles.danger}
                  onClick={async () => {
                    if (!window.confirm(t('screening.declineConfirm', { org: r.orgName }))) return
                    await updateRequest(r.id, 'declined').catch(() => {})
                    load()
                  }}
                >
                  {t('screening.decline')}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Staff → Clinic days: plan mobile clinic and screening days, and answer organisations' requests. */
export default function StaffScreenings() {
  const { t, i18n } = useTranslation('staff')
  useDocumentTitle(t('screening.title'))
  const { data, error, refresh } = useStaffData(staffEvents)
  const [prefill, setPrefill] = useState(null)
  const [pending, setPending] = useState(null)
  const [version, setVersion] = useState(0)
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  const schedule = (r) => {
    setPending(r)
    setPrefill({
      title: t('screening.sponsoredTitle', { org: r.orgName }),
      place: r.place,
      date: r.date,
      orgId: r.orgId,
      private: true,
      capacity: String(r.headcount),
    })
    document.getElementById('new-clinic-day')?.scrollIntoView({ behavior: 'smooth' })
  }
  const created = async (id) => {
    if (pending) {
      await updateRequest(pending.id, 'scheduled', id).catch(() => {})
      setPending(null)
      setVersion((v) => v + 1)
    }
    setPrefill(null)
    refresh()
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('screening.title')}</h1>
      <p className={styles.muted}>{t('screening.intro')}</p>
      <Requests onSchedule={schedule} version={version} />
      <EventForm key={prefill ? `${prefill.orgId}-${prefill.date}` : 'blank'} prefill={prefill} onDone={created} />
      {error && <p className={styles.empty}>{t('loadError')}</p>}
      {data?.length === 0 && <p className={styles.empty}>{t('screening.empty')}</p>}
      {data?.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('screening.cols.day')}</th>
                <th scope="col">{t('screening.cols.where')}</th>
                <th scope="col">{t('screening.cols.registered')}</th>
                <th scope="col">{t('screening.cols.screened')}</th>
                <th scope="col">
                  <span className="sr-only">{t('screening.cols.open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    {e.title}
                    <span className={styles.small} style={{ display: 'block' }}>
                      {fmt.format(new Date(`${e.date}T12:00:00`))}, {e.starts}–{e.ends}
                      {e.status !== 'open' && ` · ${t(`screening.states.${e.status}`)}`}
                    </span>
                  </th>
                  <td>
                    {e.place}
                    {e.sponsor && (
                      <span className={styles.small} style={{ display: 'block' }}>
                        {e.private ? t('screening.privateFor', { org: e.sponsor }) : t('screening.sponsoredBy', { org: e.sponsor })}
                      </span>
                    )}
                  </td>
                  <td>
                    {e.registered}
                    {e.capacity ? ` / ${e.capacity}` : ''}
                  </td>
                  <td>{e.screened}</td>
                  <td>
                    <Link to={`/staff/screenings/${e.id}`} className={styles.rowLink}>
                      {t('screening.openDay')}
                    </Link>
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
