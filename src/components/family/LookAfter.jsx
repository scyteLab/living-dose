import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { UserPlus } from 'lucide-react'
import styles from './Profile.module.css'
import Button from '@/components/ui/Button'
import useFamilyCare from '@/hooks/useFamilyCare'
import { bandFor, SLOTS } from '@/lib/familyCare/familyCare'

/** "People you look after" on /family: the household members with a profile each. */
export default function LookAfter({ userId }) {
  const { t } = useTranslation('family')
  const ta = useTranslation('account').t
  const { members, record } = useFamilyCare(userId)
  const date = new Date().toLocaleDateString('en-CA')
  return (
    <section className={styles.section} aria-labelledby="look-after">
      <div className={styles.sectionHead}>
        <h2 id="look-after" className={styles.h2}>
          {t('profiles.title')}
        </h2>
        <Button to="/account/household" variant="outline" size="sm">
          <UserPlus size={15} strokeWidth={2.2} aria-hidden="true" /> {t('profiles.add')}
        </Button>
      </div>
      <p className={styles.meta}>{t('profiles.intro')}</p>
      {members.length === 0 ? (
        <p className={styles.meta}>{t('profiles.empty')}</p>
      ) : (
        <ul className={styles.people}>
          {members.map((m) => {
            const rec = record(m.id)
            const meals = SLOTS.filter((s) => rec.days[date]?.meals?.[s]).length
            return (
              <li key={m.id}>
                <Link to={`/family/people/${m.id}`} className={styles.person}>
                  <span className={styles.avatar} aria-hidden="true">
                    {m.name[0]}
                  </span>
                  <span className={styles.personBody}>
                    <span className={styles.personName}>{m.name}</span>
                    <span className={styles.meta}>
                      {ta(`household.relationships.${m.relationship}`)} · {t(`person.bandsShort.${bandFor(m, rec.birthYear)}`)}
                    </span>
                    <span className={styles.meta}>{t('profiles.todayMeals', { count: meals, total: SLOTS.length })}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
