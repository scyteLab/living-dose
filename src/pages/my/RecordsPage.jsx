import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera, ExternalLink, FileHeart, FileText, FlaskConical, Image as ImageIcon, Lock, Pill, ScanLine, Share2, Trash2, Upload } from 'lucide-react'
import clsx from 'clsx'
import { HubHeader } from '@/components/member/Hub'
import hub from '@/components/member/Hub.module.css'
import tools from '@/components/member/Tools.module.css'
import styles from '@/components/member/Records.module.css'
import Button from '@/components/ui/Button'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { toIso } from '@/lib/mealPlan/storage'
import { ACCEPT, KINDS, checkFile, fileUrl, listDocuments, removeDocument, setShared, sizeText, uploadDocument } from '@/lib/records/records'
import { formatLocale } from '@/i18n'

const ICON = { lab: FlaskConical, prescription: Pill, scan: ScanLine, letter: FileText, other: FileHeart }

/** Open a file in a new tab. The tab opens first so phones don't block it. */
async function openFile(getUrl) {
  const tab = window.open('', '_blank')
  try {
    let url = await getUrl()
    if (url?.startsWith('data:')) url = URL.createObjectURL(await (await fetch(url)).blob())
    if (tab && url) tab.location.href = url
    else if (url) window.location.href = url
  } catch {
    tab?.close()
    throw new Error('open')
  }
}

function UploadForm({ file, onCancel, onSave, busy, error }) {
  const { t } = useTranslation('member')
  const [kind, setKind] = useState('lab')
  const [title, setTitle] = useState(t('records.kinds.lab'))
  const [titleTouched, setTitleTouched] = useState(false)
  const [takenOn, setTakenOn] = useState(toIso(new Date()))
  const [note, setNote] = useState('')
  const ids = { title: useId(), date: useId(), note: useId() }
  const isImage = file.type.startsWith('image/')

  const pickKind = (k) => {
    setKind(k)
    if (!titleTouched) setTitle(t(`records.kinds.${k}`))
  }

  return (
    <form
      className={tools.goalForm}
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ kind, title, takenOn, note })
      }}
      aria-labelledby="rec-form-h"
    >
      <h2 id="rec-form-h" className={tools.calcTitle}>
        {t('records.form.title')}
      </h2>
      <p className={styles.fileLine}>
        {isImage ? <ImageIcon size={18} strokeWidth={2} aria-hidden="true" /> : <FileText size={18} strokeWidth={2} aria-hidden="true" />}
        <span className={styles.fileName}>{file.name}</span>
        <span className={hub.small}>{sizeText(file.size)}</span>
      </p>

      <fieldset className={tools.field}>
        <legend className={tools.fieldLabel}>{t('records.form.kind')}</legend>
        <div className={tools.choices}>
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className={clsx(tools.choice, kind === k && tools.choiceOn)} onClick={() => pickKind(k)}>
              {t(`records.kinds.${k}`)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className={tools.fields}>
        <div className={clsx(tools.field, tools.fieldWide)}>
          <label htmlFor={ids.title} className={tools.fieldLabel}>
            {t('records.form.name')}
          </label>
          <input
            id={ids.title}
            className={tools.text}
            maxLength={120}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setTitleTouched(true)
            }}
            placeholder={t('records.form.nameHint')}
          />
        </div>
        <div className={tools.field}>
          <label htmlFor={ids.date} className={tools.fieldLabel}>
            {t('records.form.date')}
          </label>
          <input id={ids.date} type="date" className={tools.text} max={toIso(new Date())} value={takenOn} onChange={(e) => setTakenOn(e.target.value)} />
        </div>
        <div className={clsx(tools.field, tools.fieldWide)}>
          <label htmlFor={ids.note} className={tools.fieldLabel}>
            {t('records.form.note')}
          </label>
          <textarea
            id={ids.note}
            className={clsx(tools.text, styles.note)}
            maxLength={500}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('records.form.noteHint')}
          />
        </div>
      </div>

      {error && (
        <p className={tools.formError} role="alert">
          {t(`records.errors.${error}`)}
        </p>
      )}

      <div className={hub.buttons}>
        <Button type="submit" variant="action" disabled={busy}>
          <Upload size={18} strokeWidth={2.2} aria-hidden="true" />
          {busy ? t('records.form.saving') : t('records.form.save')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {t('goals.form.cancel')}
        </Button>
      </div>
    </form>
  )
}

function DocCard({ doc, userId, onRemove, onShare }) {
  const { t, i18n } = useTranslation('member')
  const [confirming, setConfirming] = useState(false)
  const [problem, setProblem] = useState(null)
  const Icon = ICON[doc.kind] ?? FileHeart
  const date = doc.takenOn ?? doc.createdAt.slice(0, 10)
  const dateText = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00`))

  const open = () => {
    setProblem(null)
    openFile(() => fileUrl(userId, doc)).catch(() => setProblem('open'))
  }

  return (
    <li className={styles.doc}>
      <div className={styles.docHead}>
        <span className={clsx(tools.typeIcon, tools.goalIcon, tools.tint_sky)} aria-hidden="true">
          <Icon size={20} strokeWidth={2} />
        </span>
        <div className={tools.goalText}>
          <h3 className={tools.goalTitle}>{doc.title}</h3>
          <p className={hub.small}>
            {t(`records.kinds.${doc.kind}`)} · {dateText} · {sizeText(doc.size)}
          </p>
          {doc.note && <p className={styles.docNote}>{doc.note}</p>}
        </div>
      </div>

      {confirming ? (
        <div className={tools.confirm} role="alert">
          <p>{t('records.deleteAsk')}</p>
          <div className={hub.buttons}>
            <Button size="sm" variant="outline" onClick={onRemove}>
              {t('goals.card.deleteYes')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
              {t('goals.card.deleteNo')}
            </Button>
          </div>
        </div>
      ) : (
        <div className={tools.goalActions}>
          <button type="button" className={tools.chipButton} onClick={open}>
            <ExternalLink size={16} strokeWidth={2.2} aria-hidden="true" />
            {t('records.open')}
          </button>
          <button
            type="button"
            className={clsx(tools.chipButton, doc.shared && styles.sharedOn)}
            aria-pressed={doc.shared}
            onClick={() => onShare(!doc.shared)}
          >
            {doc.shared ? <Share2 size={16} strokeWidth={2.2} aria-hidden="true" /> : <Lock size={16} strokeWidth={2.2} aria-hidden="true" />}
            {doc.shared ? t('records.shared') : t('records.private')}
          </button>
          <button
            type="button"
            className={clsx(tools.chipButton, tools.chipQuiet)}
            onClick={() => setConfirming(true)}
            aria-label={t('records.delete', { name: doc.title })}
          >
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
      {problem && (
        <p className={tools.formError} role="alert">
          {t('records.errors.open')}
        </p>
      )}
    </li>
  )
}

/** Lab results, prescriptions and other medical documents, kept safely in one place. */
export default function RecordsPage() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('records.title'))
  const { user } = useAuth()
  const [docs, setDocs] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')
  const photoInput = useRef(null)
  const fileInput = useRef(null)

  useEffect(() => {
    let alive = true
    listDocuments(user.id)
      .then((d) => alive && setDocs(d))
      .catch((e) => {
        if (!alive) return
        setDocs([])
        setLoadError(e.kind ?? 'generic')
      })
    return () => {
      alive = false
    }
  }, [user.id])

  const choose = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const problem = checkFile(f)
    setError(problem)
    setFile(problem ? null : f)
  }

  const save = async (meta) => {
    setBusy(true)
    setError(null)
    try {
      const doc = await uploadDocument(user.id, file, meta)
      setDocs((d) => [doc, ...(d ?? [])])
      setFile(null)
    } catch (e) {
      setError(e.kind ?? 'upload')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (doc) => {
    try {
      await removeDocument(user.id, doc)
      setDocs((d) => d.filter((x) => x.id !== doc.id))
    } catch {
      setError('generic')
    }
  }

  const share = async (doc, shared) => {
    setDocs((d) => d.map((x) => (x.id === doc.id ? { ...x, shared } : x)))
    try {
      await setShared(user.id, doc, shared)
    } catch {
      setDocs((d) => d.map((x) => (x.id === doc.id ? { ...x, shared: !shared } : x)))
      setError('generic')
    }
  }

  if (docs === null) return <div className={hub.loading} role="status" aria-label={t('records.title')} />

  const kindsPresent = KINDS.filter((k) => docs.some((d) => d.kind === k))
  const shown = filter === 'all' ? docs : docs.filter((d) => d.kind === filter)

  return (
    <div className={hub.page}>
      <HubHeader icon={FileHeart} tone="sky" title={t('records.title')} intro={t('records.intro')} />

      <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={choose} tabIndex={-1} aria-hidden="true" />
      <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" onChange={choose} tabIndex={-1} aria-hidden="true" />

      {loadError === 'notSetUp' ? (
        <p className={tools.formError} role="alert">
          {t('records.errors.notSetUp')}
        </p>
      ) : file ? (
        <UploadForm
          file={file}
          busy={busy}
          error={error}
          onCancel={() => {
            setFile(null)
            setError(null)
          }}
          onSave={save}
        />
      ) : (
        <section className={styles.drop} aria-labelledby="rec-add-h">
          <h2 id="rec-add-h" className={tools.calcTitle}>
            {t('records.addTitle')}
          </h2>
          <p className={hub.muted}>{t('records.addBody')}</p>
          <div className={hub.buttons}>
            <Button variant="action" onClick={() => photoInput.current?.click()}>
              <Camera size={18} strokeWidth={2.2} aria-hidden="true" />
              {t('records.takePhoto')}
            </Button>
            <Button variant="outline" onClick={() => fileInput.current?.click()}>
              <Upload size={18} strokeWidth={2.2} aria-hidden="true" />
              {t('records.chooseFile')}
            </Button>
          </div>
          {error && (
            <p className={tools.formError} role="alert">
              {t(`records.errors.${error}`)}
            </p>
          )}
        </section>
      )}

      <p className={hub.notice}>
        <Lock size={18} strokeWidth={2} aria-hidden="true" />
        {t('records.privacy')}
      </p>

      {docs.length > 0 && (
        <section aria-labelledby="rec-list-h">
          <h2 id="rec-list-h" className={hub.sectionTitle}>
            {t('records.listTitle', { count: docs.length })}
          </h2>
          {kindsPresent.length > 1 && (
            <div className={clsx(tools.choices, styles.filters)} role="group" aria-label={t('records.filter')}>
              {['all', ...kindsPresent].map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={filter === k}
                  className={clsx(tools.choice, filter === k && tools.choiceOn)}
                  onClick={() => setFilter(k)}
                >
                  {k === 'all' ? t('records.all') : t(`records.kindsPlural.${k}`)}
                </button>
              ))}
            </div>
          )}
          <ul className={tools.goals}>
            {shown.map((d) => (
              <DocCard key={d.id} doc={d} userId={user.id} onRemove={() => remove(d)} onShare={(v) => share(d, v)} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
