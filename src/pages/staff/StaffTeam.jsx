import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, UserPlus } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { formatLocale } from '@/i18n'
import { ROLES } from '@/lib/staff/access'
import { checkMember, listTeam, setRole } from '@/lib/staff/team'

function RoleSelect({ value, onChange, id, label }) {
  const { t } = useTranslation('staff')
  return (
    <select id={id} aria-label={label} className={own.input} value={value} onChange={(e) => onChange(e.target.value)}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {t(`roles.${r}`)}
        </option>
      ))}
    </select>
  )
}

function Status({ state, base }) {
  const { t } = useTranslation('staff')
  if (!state || state === 'saving') return null
  if (state === 'saved')
    return (
      <span className={styles.ok} role="status">
        <Check size={14} strokeWidth={3} aria-hidden="true" /> {t(`${base}.saved`)}
      </span>
    )
  return (
    <span className={styles.errorText} role="alert">
      {t(`team.errors.${state}`, t('team.errors.error'))}
    </span>
  )
}

function AddForm({ staff, me, onDone }) {
  const { t } = useTranslation('staff')
  const [v, setV] = useState({ email: '', role: 'support' })
  const [state, setState] = useState(null)
  const add = async (e) => {
    e.preventDefault()
    const bad = checkMember(v)
    if (bad) return setState(bad)
    setState('saving')
    try {
      await setRole(staff, me, v.email, v.role)
      setState('saved')
      setV({ email: '', role: v.role })
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <form className={clsx(styles.panel, own.settings)} onSubmit={add} noValidate>
      <h2 className={styles.dayTitle}>{t('team.add')}</h2>
      <label className={own.field} style={{ flex: '1 1 260px' }}>
        <span>{t('team.email')}</span>
        <input
          type="email"
          className={own.input}
          value={v.email}
          placeholder="name@example.com"
          autoComplete="off"
          onChange={(e) => (setV({ ...v, email: e.target.value }), setState(null))}
        />
      </label>
      <label className={own.field} style={{ flex: '0 1 220px' }}>
        <span>{t('team.role')}</span>
        <RoleSelect value={v.role} onChange={(role) => (setV({ ...v, role }), setState(null))} />
      </label>
      <Button type="submit" size="sm" disabled={state === 'saving'}>
        <UserPlus size={16} strokeWidth={2.2} aria-hidden="true" /> {t('team.addButton')}
      </Button>
      <Status state={state} base="team" />
      <p className={styles.small} style={{ flexBasis: '100%' }}>
        {t('team.roleHelp', { areas: t(`roleAreas.${v.role}`) })}
      </p>
    </form>
  )
}

function MemberRow({ member, staff, me, onDone, fmt }) {
  const { t } = useTranslation('staff')
  const [role, setRoleValue] = useState(member.role)
  const [state, setState] = useState(null)
  const run = async (next) => {
    setState('saving')
    try {
      await setRole(staff, me, member.email, next)
      setState('saved')
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  const remove = () => {
    if (window.confirm(t('team.removeConfirm', { email: member.email }))) run('none')
  }
  return (
    <tr>
      <td>
        <strong>{member.name || member.email}</strong>
        {member.you && <span className={styles.roleTag}> {t('team.you')}</span>}
        {member.name && <span className={own.meta}>{member.email}</span>}
        {member.lastSignIn && <span className={own.meta}>{t('team.lastSignIn', { when: fmt.format(new Date(member.lastSignIn)) })}</span>}
      </td>
      <td>
        {member.you || member.role === 'staff' ? (
          <span>{t(`roles.${member.role}`)}</span>
        ) : (
          <RoleSelect value={role} label={t('team.role')} onChange={(r) => (setRoleValue(r), setState(null))} />
        )}
        <span className={own.meta}>{t(`roleAreas.${role}`)}</span>
      </td>
      <td className={own.actions}>
        {!member.you && (
          <>
            <Button size="sm" onClick={() => run(role)} disabled={role === member.role || state === 'saving'}>
              {t('team.save')}
            </Button>
            <button type="button" className={styles.danger} onClick={remove}>
              {t('team.remove')}
            </button>
          </>
        )}
        <Status state={state} base="team" />
      </td>
    </tr>
  )
}

/** Staff → Team: the super admin gives each person one role, and changes or removes it. */
export default function StaffTeam() {
  const { t, i18n } = useTranslation('staff')
  useDocumentTitle(t('team.title'))
  const { user, firstName } = useAuth()
  const me = { email: user?.email ?? '', name: firstName }
  const loader = useCallback(() => listTeam({ email: user?.email ?? '', name: firstName }), [user?.email, firstName])
  const { data, error, refresh, staff } = useStaffData(loader)
  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('team.title')}</h1>
      <p className={styles.muted}>{t('team.intro')}</p>
      <AddForm staff={staff} me={me} onDone={refresh} />
      {error && <p className={styles.empty}>{t('loadError')}</p>}
      {!data && !error && <div className={styles.loading} role="status" />}
      {data && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('team.cols.person')}</th>
                <th scope="col">{t('team.cols.role')}</th>
                <th scope="col">
                  <span className="sr-only">{t('team.cols.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <MemberRow key={`${m.email}-${m.role}`} member={m} staff={staff} me={me} onDone={refresh} fmt={fmt} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.small}>{t('team.signInAgain')}</p>
    </div>
  )
}
