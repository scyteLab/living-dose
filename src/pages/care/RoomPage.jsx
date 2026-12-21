import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ConsultationRoom from '@/components/care/ConsultationRoom'
import hub from '@/components/member/Hub.module.css'
import Button from '@/components/ui/Button'
import { PROFESSIONALS_BY_ID } from '@/data/professionals'
import useAuth from '@/hooks/useAuth'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import { getAppointment } from '@/lib/care/appointments'

/** The member's side of the consultation room. */
export default function RoomPage() {
  const { appointmentId } = useParams()
  const { t } = useTranslation('member')
  const tc = useTranslation('care').t
  useDocumentTitle(t('room.docTitle'))
  const { user } = useAuth()
  const [appt, setAppt] = useState(undefined)

  useEffect(() => {
    let alive = true
    getAppointment(user.id, appointmentId)
      .then((a) => alive && setAppt(a ?? null))
      .catch(() => alive && setAppt(null))
    return () => {
      alive = false
    }
  }, [user.id, appointmentId])

  if (appt === undefined) return <div className={hub.loading} role="status" aria-label={t('room.docTitle')} />
  const p = appt && PROFESSIONALS_BY_ID[appt.professionalId]
  if (!appt || !p) {
    return (
      <div className={hub.empty}>
        <p>{t('room.notFound')}</p>
        <Button to="/care/appointments" variant="outline">
          {tc('myAppointments')}
        </Button>
      </div>
    )
  }

  return (
    <ConsultationRoom
      appt={appt}
      role="member"
      otherName={p.name}
      otherDetail={p.title}
      backTo={`/care/appointments/${appt.id}`}
      backLabel={t('room.backToBooking')}
    />
  )
}
