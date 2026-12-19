import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HeartPulse, NotebookPen, ShoppingBasket, Users, Video } from 'lucide-react'
import clsx from 'clsx'
import styles from './Home.module.css'

const ACTIONS = [
  { id: 'book', to: '/care', icon: Video, tone: 'sky' },
  { id: 'logMeal', to: '/nutrition/diary', icon: NotebookPen, tone: 'ember' },
  { id: 'checkHealth', to: '/check-in', icon: HeartPulse, tone: 'leaf' },
  { id: 'shop', to: '/shop', icon: ShoppingBasket, tone: 'leaf' },
  { id: 'community', to: '/community', icon: Users, tone: 'plum' },
]

export default function QuickActions() {
  const { t } = useTranslation('member')
  return (
    <section aria-labelledby="quick-h">
      <h2 id="quick-h" className={styles.sectionTitle}>
        {t('home.quick.title')}
      </h2>
      <ul className={styles.quick}>
        {ACTIONS.map(({ id, to, icon: Icon, tone }) => (
          <li key={id}>
            <Link to={to} className={styles.quickItem}>
              <span className={clsx(styles.quickIcon, styles[`tint_${tone}`])} aria-hidden="true">
                <Icon size={22} strokeWidth={2} />
              </span>
              {t(`home.quick.${id}`)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
