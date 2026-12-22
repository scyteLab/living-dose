import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus, Trophy } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import form from '@/components/staff/Catalogue.module.css'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { adminChallenges, challengeState, checkChallenge, createChallenge, endChallenge, KINDS, lagosToday } from '@/lib/org/wellness'

const addDays = (date, n) => new Date(new Date(`${date}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)

function NewChallenge({ org, onDone }) {
  const { t } = useTranslation('org')
  const today = lagosToday()
  const blank = { kind: 'checkin', title: t('challenges.defaultTitle', { count: 20 }), target: 20, startsOn: today, endsOn: addDays(today, 29) }
  const [v, setV] = useState(blank)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (patch) => (setV((x) => ({ ...x, ...patch })), setError(null))
  const save = async (e) => {
    e.preventDefault()
    const bad = checkChallenge(v, today)
    if (bad) return setError(bad)
    setBusy(true)
    try {
      await createChallenge(org, v)
      setV(blank)
      onDone()
    } catch (err) {
      setError(err.kind ?? 'failed')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className={`${styles.panel} ${form.settings}`} onSubmit={save} noValidate>
      <h2 className={styles.dayTitle} style={{ flexBasis: '100%' }}>
        {t('challenges.new')}
      </h2>
      <label className={form.field} style={{ flex: '1 1 220px' }}>
        <span>{t('challenges.kind')}</span>
        <select
          className={form.input}
          value={v.kind}
          onChange={(e) =>
            set({
              kind: e.target.value,
              title: e.target.value === 'checkin' ? t('challenges.defaultTitle', { count: v.target }) : t('challenges.defaultCheckTitle'),
            })
          }
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`challenges.kinds.${k}`)}
            </option>
          ))}
        </select>
      </label>
      <label className={form.field} style={{ flex: '2 1 260px' }}>
        <span>{t('challenges.name')}</span>
        <input className={form.input} maxLength={80} value={v.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      {v.kind === 'checkin' && (
        <label className={form.field} style={{ flex: '0 1 140px' }}>
          <span>{t('challenges.target')}</span>
          <input
            className={form.input}
            type="number"
            min="1"
            max="60"
            value={v.target}
            onChange={(e) =>
              set({
                target: e.target.value,
                // keep the suggested name in step until they type their own
                ...(v.title === t('challenges.defaultTitle', { count: v.target }) ? { title: t('challenges.defaultTitle', { count: e.target.value }) } : {}),
              })
            }
          />
        </label>
      )}
      <label className={form.field} style={{ flex: '0 1 170px' }}>
        <span>{t('challenges.starts')}</span>
        <input className={form.input} type="date" value={v.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
      </label>
      <label className={form.field} style={{ flex: '0 1 170px' }}>
        <span>{t('challenges.ends')}</span>
        <input className={form.input} type="date" min={today} value={v.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
      </label>
      <div style={{ flexBasis: '100%', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button type="submit" size="sm" disabled={busy}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> {t('challenges.start')}
        </Button>
        {error && (
          <span className={styles.errorText} role="alert">
            {t(`challenges.errors.${error}`, t('challenges.errors.failed'))}
          </span>
        )}
      </div>
      <p className={styles.small} style={{ flexBasis: '100%' }}>
        {t(`challenges.explain.${v.kind}`)}
      </p>
    </form>
  )
}

/** Organisation portal → Challenges: start wellness challenges and see totals only. */
export default function OrgChallenges() {
  const { org } = useOutletContext()
  const { t, i18n } = useTranslation('org')
  useDocumentTitle(t('challenges.title'))
  const [list, setList] = useState(null)
  const [error, setError] = useState(false)
  const load = useCallback(() => {
    adminChallenges(org)
      .then((l) => (setList(l), setError(false)))
      .catch(() => setError(true))
  }, [org])
  useEffect(load, [load])
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })
  const day = (d) => fmt.format(new Date(`${d}T12:00:00`))
  const show = (n, c) => (c.smallGroup || n === null ? t('challenges.hidden') : n)

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('challenges.title')}</h1>
      <p className={styles.muted}>{t('challenges.intro')}</p>
      <NewChallenge org={org} onDone={load} />
      {error && <p className={styles.empty}>{t('challenges.loadError')}</p>}
      {list?.length === 0 && <p className={styles.empty}>{t('challenges.empty')}</p>}
      {list?.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('challenges.cols.challenge')}</th>
                <th scope="col">{t('challenges.cols.dates')}</th>
                <th scope="col">{t('challenges.cols.joined')}</th>
                <th scope="col">{t('challenges.cols.reached')}</th>
                <th scope="col">
                  <span className="sr-only">{t('challenges.cols.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const state = challengeState(c)
                return (
                  <tr key={c.id}>
                    <th scope="row">
                      <Trophy size={15} strokeWidth={2.2} aria-hidden="true" /> {c.title}
                      <span className={styles.small} style={{ display: 'block' }}>
                        {t(`challenges.goal.${c.kind}`, { count: c.target })}
                      </span>
                    </th>
                    <td>
                      {day(c.startsOn)} – {day(c.endsOn)}
                      <span className={styles.small} style={{ display: 'block' }}>
                        {t(`challenges.states.${state}`)}
                      </span>
                    </td>
                    <td>
                      {show(c.joined, c)}
                      {c.joined !== null && !c.smallGroup && c.enrolled > 0 && (
                        <span className={styles.small} style={{ display: 'block' }}>
                          {t('challenges.ofEnrolled', { pct: Math.round((c.joined / c.enrolled) * 100), enrolled: c.enrolled })}
                        </span>
                      )}
                    </td>
                    <td>{show(c.reached, c)}</td>
                    <td>
                      {state !== 'ended' && (
                        <button
                          type="button"
                          className={styles.danger}
                          onClick={async () => {
                            if (!window.confirm(t(state === 'upcoming' ? 'challenges.deleteConfirm' : 'challenges.endConfirm', { title: c.title }))) return
                            await endChallenge(c.id).catch(() => {})
                            load()
                          }}
                        >
                          {state === 'upcoming' ? t('challenges.delete') : t('challenges.end')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.small}>{t('challenges.privacy')}</p>
    </div>
  )
}
