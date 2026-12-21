import { useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ConsultationRoom from '@/components/care/ConsultationRoom'
import styles from '@/components/staff/Staff.module.css'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { proConsultation } from '@/lib/pro/service'

/** The professional's side of the consultation room. */
export default function ProRoom() {
  const pro = useOutletContext()
  const { appointmentId } = useParams()
  const { t } = useTranslation('pro')
  const tm = useTranslation('member').t
  useDocumentTitle(tm('room.docTitle'))
  const [appt, setAppt] = useState(undefined)

  useEffect(() => {
    let alive = true
    proConsultation(pro.id, appointmentId)
      .then((d) => alive && setAppt(d.appt ?? null))
      .catch(() => alive && setAppt(null))
    return () => {
      alive = false
    }
  }, [pro.id, appointmentId])

  if (appt === undefined) return <div className={styles.loading} role="status" aria-label={tm('room.docTitle')} />
  if (!appt) {
    return (
      <div className={styles.page}>
        <p className={styles.empty}>{t('consult.notFound')}</p>
        <Link to="/pro" className={styles.backLink}>
          {t('consult.back')}
        </Link>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <ConsultationRoom
        appt={appt}
        role="professional"
        otherName={appt.memberName || t('schedule.member')}
        backTo={`/pro/consultations/${appt.id}`}
        backLabel={tm('room.backToConsultation')}
      />
    </div>
  )
}
