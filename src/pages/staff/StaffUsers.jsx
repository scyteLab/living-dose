import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import Button from '@/components/ui/Button'
import { formatLocale } from '@/i18n'
import { findUsers, setSuspended } from '@/lib/staff/people'

/** Staff → Users: find a member, see the basics, and suspend or restore their account. */
export default function StaffUsers() {
  const { t, i18n } = useTranslation('staff')
  useDocumentTitle(t('users.title'))
  const { user } = useAuth()
  const staff = { id: user?.id, name: user?.email }
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)
  const [problem, setProblem] = useState(null)
  const [done, setDone] = useState(null)
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })
  const day = (d) => (d ? fmt.format(new Date(d)) : '–')

  const search = async (e, { keepMessage = false } = {}) => {
    e?.preventDefault()
    setProblem(null)
    if (!keepMessage) setDone(null)
    try {
      setList(await findUsers(q))
    } catch (err) {
      setProblem(err.kind ?? 'error')
    }
  }
  const toggle = async (u) => {
    let reason = ''
    if (!u.suspended) {
      reason = window.prompt(t('users.reasonPrompt', { email: u.email })) ?? ''
      if (!reason.trim()) return
    } else if (!window.confirm(t('users.restoreConfirm', { email: u.email }))) return
    try {
      await setSuspended(staff, u, !u.suspended, reason)
      setDone(u.suspended ? 'restored' : 'suspended')
      search(null, { keepMessage: true })
    } catch (err) {
      setProblem(err.kind ?? 'error')
    }
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('users.title')}</h1>
      <p className={styles.muted}>{t('users.intro')}</p>
      <form className={own.settings} onSubmit={search} role="search">
        <label className={own.field} style={{ flex: '1 1 320px' }}>
          <span>{t('users.search')}</span>
          <input className={own.input} type="search" value={q} placeholder={t('users.searchPlaceholder')} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Button type="submit" size="sm">
          <Search size={16} strokeWidth={2.2} aria-hidden="true" /> {t('users.find')}
        </Button>
      </form>
      {problem && (
        <p className={styles.errorText} role="alert">
          {t(`users.errors.${problem}`, t('users.errors.error'))}
        </p>
      )}
      {done && (
        <p className={styles.ok} role="status">
          {t(`users.done.${done}`)}
        </p>
      )}
      {list?.length === 0 && <p className={styles.empty}>{t('users.none')}</p>}
      {list?.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('users.cols.person')}</th>
                <th scope="col">{t('users.cols.joined')}</th>
                <th scope="col">{t('users.cols.activity')}</th>
                <th scope="col">{t('users.cols.status')}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <th scope="row">
                    {u.name || u.email}
                    <span className={styles.small} style={{ display: 'block' }}>
                      {u.email}
                      {u.role && ` · ${t(`users.roles.${u.role}`, u.role)}`}
                      {u.org && ` · ${u.org}`}
                    </span>
                  </th>
                  <td>
                    {day(u.createdAt)}
                    <span className={styles.small} style={{ display: 'block' }}>
                      {t('users.lastSeen', { date: day(u.lastSignIn) })}
                    </span>
                  </td>
                  <td>{t('users.counts', { orders: u.orders ?? 0, consultations: u.consultations ?? 0 })}</td>
                  <td>
                    {u.suspended ? <strong className={styles.errorText}>{t('users.suspended')}</strong> : t('users.active')}{' '}
                    <button type="button" className={styles.danger} onClick={() => toggle(u)}>
                      {u.suspended ? t('users.restore') : t('users.suspend')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.small}>{t('users.note')}</p>
    </div>
  )
}
