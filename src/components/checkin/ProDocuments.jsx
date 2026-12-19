import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, FileHeart } from 'lucide-react'
import staff from '@/components/staff/Staff.module.css'
import styles from './ProDocuments.module.css'
import { fileUrl, sharedDocuments, sizeText } from '@/lib/records/records'
import { formatLocale } from '@/i18n'

/** For doctors: lab results and prescriptions the member shared for this consultation. */
export default function ProDocuments({ appointmentId }) {
  const { t, i18n } = useTranslation('pro')
  const [docs, setDocs] = useState([])
  const [problem, setProblem] = useState(false)

  useEffect(() => {
    let alive = true
    sharedDocuments(appointmentId).then((d) => alive && setDocs(d))
    return () => {
      alive = false
    }
  }, [appointmentId])

  const fmt = new Intl.DateTimeFormat(formatLocale(i18n.language), { day: 'numeric', month: 'short', year: 'numeric' })

  const open = async (doc) => {
    setProblem(false)
    const tab = window.open('', '_blank')
    try {
      const url = await fileUrl(null, doc)
      if (tab) tab.location.href = url
    } catch {
      tab?.close()
      setProblem(true)
    }
  }

  return (
    <section className={staff.panel}>
      <h2 className={staff.dayTitle}>{t('consult.documents')}</h2>
      {docs.length === 0 ? (
        <p className={staff.muted}>{t('consult.noDocuments')}</p>
      ) : (
        <ul className={styles.list}>
          {docs.map((d) => (
            <li key={d.id} className={styles.item}>
              <FileHeart size={18} strokeWidth={2} aria-hidden="true" />
              <span className={styles.text}>
                <strong>{d.title}</strong>
                <br />
                <span className={staff.small}>
                  {t(`consult.docKinds.${d.kind}`)} · {fmt.format(new Date(`${d.takenOn ?? d.createdAt.slice(0, 10)}T12:00:00`))} · {sizeText(d.size)}
                </span>
                {d.note && (
                  <>
                    <br />
                    <span className={staff.small}>{d.note}</span>
                  </>
                )}
              </span>
              <button type="button" className={styles.open} onClick={() => open(d)} aria-label={t('consult.openDocument', { name: d.title })}>
                <ExternalLink size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p className={staff.muted} role="alert">
          {t('consult.documentError')}
        </p>
      )}
    </section>
  )
}
