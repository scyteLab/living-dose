import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, Send } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import form from '@/components/staff/Catalogue.module.css'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { lagosToday } from '@/lib/screening/results'
import { checkRequest, orgScreenings, requestScreening, TESTS } from '@/lib/screening/service'

const inDays = (n) => new Date(new Date(`${lagosToday()}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)

function RequestForm({ org, onDone }) {
  const { t } = useTranslation('org')
  const blank = { date: inDays(21), place: '', headcount: '', tests: ['bp', 'sugar', 'bmi'], notes: '' }
  const [v, setV] = useState(blank)
  const [state, setState] = useState(null)
  const set = (patch) => (setV((x) => ({ ...x, ...patch })), setState(null))
  const send = async (e) => {
    e.preventDefault()
    const bad = checkRequest(v)
    if (bad) return setState(bad)
    setState('saving')
    try {
      await requestScreening(org, v)
      setV(blank)
      setState('sent')
      onDone()
    } catch (err) {
      setState(err.kind ?? 'failed')
    }
  }
  return (
    <form className={`${styles.panel} ${form.settings}`} onSubmit={send} noValidate>
      <h2 className={styles.dayTitle} style={{ flexBasis: '100%' }}>
        {t('screenings.request')}
      </h2>
      <label className={form.field} style={{ flex: '0 1 180px' }}>
        <span>{t('screenings.date')}</span>
        <input className={form.input} type="date" min={inDays(7)} value={v.date} onChange={(e) => set({ date: e.target.value })} />
      </label>
      <label className={form.field} style={{ flex: '2 1 260px' }}>
        <span>{t('screenings.place')}</span>
        <input
          className={form.input}
          maxLength={200}
          value={v.place}
          placeholder={t('screenings.placePlaceholder')}
          onChange={(e) => set({ place: e.target.value })}
        />
      </label>
      <label className={form.field} style={{ flex: '0 1 150px' }}>
        <span>{t('screenings.headcount')}</span>
        <input className={form.input} type="number" min="5" value={v.headcount} onChange={(e) => set({ headcount: e.target.value })} />
      </label>
      <fieldset style={{ flexBasis: '100%', border: 0, padding: 0, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        <legend className={styles.label} style={{ marginBottom: 6 }}>
          {t('screenings.tests')}
        </legend>
        {TESTS.map((x) => (
          <label key={x} className={form.check}>
            <input
              type="checkbox"
              checked={v.tests.includes(x)}
              onChange={(e) => set({ tests: e.target.checked ? [...v.tests, x] : v.tests.filter((y) => y !== x) })}
            />
            {t(`screenings.testNames.${x}`)}
          </label>
        ))}
      </fieldset>
      <label className={form.field} style={{ flex: '1 1 100%' }}>
        <span>{t('screenings.notes')}</span>
        <input className={form.input} maxLength={500} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      <div style={{ flexBasis: '100%', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button type="submit" size="sm" disabled={state === 'saving'}>
          <Send size={16} strokeWidth={2.2} aria-hidden="true" /> {t('screenings.send')}
        </Button>
        {state === 'sent' && (
          <span className={styles.ok} role="status">
            <Check size={14} strokeWidth={3} aria-hidden="true" /> {t('screenings.sent')}
          </span>
        )}
        {state && !['saving', 'sent'].includes(state) && (
          <span className={styles.errorText} role="alert">
            {t(`screenings.errors.${state}`, t('screenings.errors.failed'))}
          </span>
        )}
      </div>
    </form>
  )
}

/** Organisation portal → Health screenings: request a sponsored screening day and see totals afterwards. */
export default function OrgScreenings() {
  const { org } = useOutletContext()
  const { t, i18n } = useTranslation('org')
  useDocumentTitle(t('screenings.title'))
  const [data, setData] = useState(null)
  const load = useCallback(() => {
    orgScreenings(org)
      .then(setData)
      .catch(() => setData({ requests: [], events: [] }))
  }, [org])
  useEffect(load, [load])
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })
  const day = (d) => fmt.format(new Date(`${d}T12:00:00`))
  const share = (n, e) => (n === null ? t('screenings.hidden') : `${n} (${Math.round((n / Math.max(1, e.screened)) * 100)}%)`)

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('screenings.title')}</h1>
      <p className={styles.muted}>{t('screenings.intro')}</p>
      <RequestForm org={org} onDone={load} />

      {data?.events?.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('screenings.cols.day')}</th>
                <th scope="col">{t('screenings.cols.screened')}</th>
                <th scope="col">{t('screenings.cols.bp')}</th>
                <th scope="col">{t('screenings.cols.sugar')}</th>
                <th scope="col">{t('screenings.cols.weight')}</th>
                <th scope="col">{t('screenings.cols.referred')}</th>
              </tr>
            </thead>
            <tbody>
              {data.events.map((e) => (
                <tr key={e.id}>
                  <th scope="row">
                    {e.title}
                    <span className={styles.small} style={{ display: 'block' }}>
                      {day(e.date)}, {e.starts}–{e.ends} · {e.place}
                    </span>
                  </th>
                  <td>{t('screenings.screenedOf', { screened: e.screened, registered: e.registered })}</td>
                  <td>{share(e.raisedBp, e)}</td>
                  <td>{share(e.raisedSugar, e)}</td>
                  <td>{share(e.weight, e)}</td>
                  <td>{share(e.referred, e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data?.requests?.length > 0 && (
        <section className={styles.panel}>
          <p className={styles.label}>{t('screenings.yourRequests')}</p>
          <ul className={styles.history}>
            {data.requests.map((r) => (
              <li key={r.id}>
                {day(r.date)} · {r.place} · {t('screenings.people', { count: r.headcount })} · <strong>{t(`screenings.states.${r.status}`)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className={styles.small}>{t('screenings.privacy')}</p>
    </div>
  )
}
