import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Building2, Check, KeyRound, Plus, UserCog } from 'lucide-react'
import clsx from 'clsx'
import styles from '@/components/staff/Staff.module.css'
import own from '@/components/staff/Catalogue.module.css'
import useStaffData from '@/components/staff/useStaffData'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { logAction } from '@/lib/staff/api'
import { isSupabaseConfigured } from '@/lib/supabase'
import { checkOrg, newOrgCode, saveOrganisation, SECTORS, setOrgAdmin, staffOrganisations } from '@/lib/org/wellness'

function Status({ state }) {
  const { t } = useTranslation('staff')
  if (!state || state === 'saving') return null
  if (state === 'saved')
    return (
      <span className={styles.ok} role="status">
        <Check size={14} strokeWidth={3} aria-hidden="true" /> {t('orgs.saved')}
      </span>
    )
  return (
    <span className={styles.errorText} role="alert">
      {t(`orgs.errors.${state}`, t('orgs.errors.error'))}
    </span>
  )
}

function OrgForm({ org, onDone, staff }) {
  const { t } = useTranslation('staff')
  const to = useTranslation('org').t
  const [v, setV] = useState({ name: org?.name ?? '', sector: org?.sector ?? 'manufacturing', seats: org?.seats ?? '', active: org?.active ?? true })
  const [state, setState] = useState(null)
  const set = (patch) => (setV((x) => ({ ...x, ...patch })), setState(null))
  const save = async (e) => {
    e.preventDefault()
    const bad = checkOrg(v)
    if (bad) return setState(bad)
    setState('saving')
    try {
      await saveOrganisation({ ...v, id: org?.id })
      if (!isSupabaseConfigured) logAction(window.localStorage, staff, org ? 'org.update' : 'org.create', v.name)
      setState('saved')
      if (!org) setV({ name: '', sector: 'manufacturing', seats: '', active: true })
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <form className={clsx(own.settings, !org && styles.panel)} onSubmit={save} noValidate>
      {!org && <h2 className={styles.dayTitle}>{t('orgs.add')}</h2>}
      <label className={own.field} style={{ flex: '2 1 220px' }}>
        <span>{t('orgs.name')}</span>
        <input className={own.input} maxLength={80} value={v.name} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label className={own.field} style={{ flex: '1 1 160px' }}>
        <span>{t('orgs.sector')}</span>
        <select className={own.input} value={v.sector} onChange={(e) => set({ sector: e.target.value })}>
          {SECTORS.map((s) => (
            <option key={s} value={s}>
              {to(`sectors.${s}`, s)}
            </option>
          ))}
        </select>
      </label>
      <label className={own.field} style={{ flex: '0 1 120px' }}>
        <span>{t('orgs.seats')}</span>
        <input className={own.input} type="number" min="1" value={v.seats ?? ''} onChange={(e) => set({ seats: e.target.value })} />
      </label>
      {org && (
        <label className={own.check}>
          <input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} /> {t('orgs.active')}
        </label>
      )}
      <Button type="submit" size="sm" disabled={state === 'saving'}>
        {org ? (
          t('orgs.save')
        ) : (
          <>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> {t('orgs.create')}
          </>
        )}
      </Button>
      <Status state={state} />
    </form>
  )
}

function AdminForm({ org, onDone, staff }) {
  const { t } = useTranslation('staff')
  const [email, setEmail] = useState('')
  const [state, setState] = useState(null)
  const run = async (address, orgId) => {
    setState('saving')
    try {
      await setOrgAdmin(address, orgId)
      if (!isSupabaseConfigured) logAction(window.localStorage, staff, 'org.admin', `${address} → ${orgId ?? 'removed'}`)
      setState('saved')
      setEmail('')
      onDone()
    } catch (err) {
      setState(err.kind ?? 'error')
    }
  }
  return (
    <div className={own.settings}>
      <form
        style={{ display: 'contents' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setState('email')
          run(email, org.id)
        }}
        noValidate
      >
        <label className={own.field} style={{ flex: '2 1 240px' }}>
          <span>{t('orgs.adminEmail')}</span>
          <input className={own.input} type="email" value={email} placeholder="hr@company.com" onChange={(e) => (setEmail(e.target.value), setState(null))} />
        </label>
        <Button type="submit" size="sm" variant="outline" disabled={state === 'saving'}>
          <UserCog size={16} strokeWidth={2.2} aria-hidden="true" /> {t('orgs.makeAdmin')}
        </Button>
      </form>
      <Status state={state} />
      {org.admins?.length > 0 && (
        <ul className={styles.small} style={{ flexBasis: '100%', margin: 0, paddingLeft: '1.2em' }}>
          {org.admins.map((a) => (
            <li key={a}>
              {a}{' '}
              <button
                type="button"
                className={styles.danger}
                onClick={() => window.confirm(t('orgs.removeAdminConfirm', { email: a, org: org.name })) && run(a, null)}
              >
                {t('orgs.removeAdmin')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Staff → Organisations: add companies, their join codes and administrators. */
export default function StaffOrganisations() {
  const { t } = useTranslation('staff')
  useDocumentTitle(t('orgs.title'))
  const { data, error, refresh, staff } = useStaffData(staffOrganisations)
  const [open, setOpen] = useState(null)

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('orgs.title')}</h1>
      <p className={styles.muted}>{t('orgs.intro')}</p>
      <OrgForm onDone={refresh} staff={staff} />
      {error && <p className={styles.empty}>{t('loadError')}</p>}
      {!data && !error && <div className={styles.loading} role="status" />}
      {data?.map((o) => (
        <section key={o.id} className={styles.panel} aria-label={o.name}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p className={styles.dayTitle}>
                <Building2 size={17} strokeWidth={2.2} aria-hidden="true" /> {o.name} {!o.active && <span className={styles.small}>({t('orgs.paused')})</span>}
              </p>
              <p className={styles.small}>{t('orgs.summary', { enrolled: o.enrolled ?? 0, seats: o.seats ?? '–', admins: o.admins?.length ?? 0 })}</p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className={styles.code}>{o.code}</span>
              <button
                type="button"
                className={styles.danger}
                onClick={async () => {
                  if (!window.confirm(t('orgs.newCodeConfirm', { org: o.name }))) return
                  await newOrgCode(o.id).catch(() => {})
                  refresh()
                }}
              >
                <KeyRound size={13} aria-hidden="true" /> {t('orgs.newCode')}
              </button>
              <Button size="sm" variant="outline" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                {open === o.id ? t('orgs.close') : t('orgs.manage')}
              </Button>
            </div>
          </div>
          {open === o.id && (
            <>
              <OrgForm org={o} onDone={refresh} staff={staff} />
              <AdminForm org={o} onDone={refresh} staff={staff} />
              <p className={styles.small}>{t('orgs.adminNote')}</p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}
