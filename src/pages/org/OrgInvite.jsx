import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Send } from 'lucide-react'
import styles from '@/components/staff/Staff.module.css'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { sendInvites } from '@/lib/org/wellness'

function CopyButton({ text, label, done }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {copied ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
      <span aria-live="polite">{copied ? done : label}</span>
    </Button>
  )
}

function EmailInvites({ org, onSent }) {
  const { t } = useTranslation('org')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    const r = await sendInvites(org, text).catch(() => ({ error: 'failed' }))
    setBusy(false)
    setResult(r)
    if (!r.error) {
      setText(r.invalid?.join('\n') ?? '')
      onSent?.()
    }
  }
  return (
    <form className={styles.panel} onSubmit={send}>
      <p className={styles.label}>{t('invite.emailTitle')}</p>
      <p className={styles.small}>{t('invite.emailIntro')}</p>
      <textarea
        className={styles.messageBox}
        style={{ minHeight: 120, width: '100%', font: 'inherit' }}
        value={text}
        aria-label={t('invite.emailTitle')}
        placeholder={'ada@company.com\nbola@company.com'}
        onChange={(e) => (setText(e.target.value), setResult(null))}
      />
      <div className={styles.rowActions}>
        <Button type="submit" size="sm" disabled={busy || !text.trim()}>
          <Send size={16} strokeWidth={2.2} aria-hidden="true" /> {t('invite.send')}
        </Button>
        {result && !result.error && (
          <span className={styles.ok} role="status">
            {t('invite.sent', { count: result.sent })}
            {result.skipped > 0 && ` ${t('invite.skipped', { count: result.skipped })}`}
            {result.failed > 0 && ` ${t('invite.failed', { count: result.failed })}`}
            {result.invalid?.length > 0 && ` ${t('invite.invalid', { count: result.invalid.length })}`}
          </span>
        )}
        {result?.error && (
          <span className={styles.errorText} role="alert">
            {t(`invite.errors.${result.error}`, t('invite.errors.failed'))}
          </span>
        )}
      </div>
      {(org.invited > 0 || org.enrolled > 0) && (
        <p className={styles.small}>{t('invite.counts', { invited: org.invited ?? 0, enrolled: org.enrolled ?? 0 })}</p>
      )}
    </form>
  )
}

export default function OrgInvite() {
  const { org, refreshOrg } = useOutletContext()
  const { t } = useTranslation('org')
  useDocumentTitle(t('invite.title'))
  const message = t('invite.message', { code: org.code })

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('invite.title')}</h1>
      <p className={styles.muted}>{t('invite.intro')}</p>
      <EmailInvites org={org} onSent={refreshOrg} />
      <section className={styles.panel}>
        <p className={styles.label}>{t('invite.code')}</p>
        <div className={styles.rowActions}>
          <span className={styles.code}>{org.code}</span>
          <CopyButton text={org.code} label={t('invite.copy')} done={t('invite.copied')} />
        </div>
      </section>
      <section className={styles.panel}>
        <p className={styles.label}>{t('invite.messageTitle')}</p>
        <p className={styles.messageBox}>{message}</p>
        <CopyButton text={message} label={t('invite.copyMessage')} done={t('invite.copied')} />
      </section>
      <section className={styles.panel}>
        <p className={styles.label}>{t('invite.steps')}</p>
        <ol className={styles.history}>
          {t('invite.stepsItems', { returnObjects: true }).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
    </div>
  )
}
