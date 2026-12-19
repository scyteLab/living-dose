import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BookOpen, ChevronRight, ClipboardPlus, HeartPulse, Stethoscope } from 'lucide-react'
import clsx from 'clsx'
import { readingMinutes } from '@/lib/learn/content'
import styles from './Home.module.css'

/**
 * New members: "Your starting point" (an assessment, an expert and something to read,
 * from the goals they picked). Afterwards: "Recommended for you".
 */
export default function ForYou({ recs, isNew }) {
  const { t } = useTranslation('member')
  const tc = useTranslation('care').t

  const rows = [
    {
      key: 'assessment',
      to: recs.assessment === 'healthCheck' ? '/health-check' : '/check-in',
      icon: recs.assessment === 'healthCheck' ? ClipboardPlus : HeartPulse,
      tone: 'ember',
      label: t('home.forYou.assessment'),
      title: t(`home.forYou.assessments.${recs.assessment}`),
    },
    {
      key: 'expert',
      to: `/care?s=${recs.expert}`,
      icon: Stethoscope,
      tone: 'sky',
      label: t('home.forYou.expert'),
      title: t('home.forYou.expertTitle', { who: tc(`specialtyOne.${recs.expert}`).toLowerCase() }),
    },
    {
      key: 'read',
      to: `/learn/${recs.article.slug}`,
      icon: BookOpen,
      tone: 'leaf',
      label: t('home.forYou.read', { count: readingMinutes(recs.article) }),
      title: recs.article.title,
    },
  ]

  return (
    <section className={styles.card} aria-labelledby="foryou-h">
      <div className={styles.cardHeadText}>
        <h2 id="foryou-h" className={styles.cardTitle}>
          {isNew ? t('home.forYou.startTitle') : t('home.forYou.title')}
        </h2>
        <p className={styles.muted}>{isNew ? t('home.forYou.startBody') : t('home.forYou.body')}</p>
      </div>
      <ul className={styles.forList}>
        {rows.map(({ key, to, icon: Icon, tone, label, title }) => (
          <li key={key}>
            <Link to={to} className={styles.forItem}>
              <span className={clsx(styles.forIcon, styles[`tint_${tone}`])} aria-hidden="true">
                <Icon size={20} strokeWidth={2} />
              </span>
              <span className={styles.forText}>
                <span className={styles.smallLabel}>{label}</span>
                <span className={styles.forTitle}>{title}</span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.chev} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
