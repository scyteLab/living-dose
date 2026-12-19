import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import styles from './Hub.module.css'

/** Title block for a "My ___" section page. */
export function HubHeader({ icon: Icon, tone, title, intro }) {
  return (
    <header className={styles.header}>
      <span className={clsx(styles.badge, styles[`tint_${tone}`])} aria-hidden="true">
        <Icon size={26} strokeWidth={1.9} />
      </span>
      <div className={styles.headerText}>
        <h1 className={styles.title}>{title}</h1>
        {intro && <p className={styles.intro}>{intro}</p>}
      </div>
    </header>
  )
}

/**
 * The tools in a section. `soon` items are shown (so members can see what's coming)
 * but aren't links.
 */
export function FeatureGrid({ title, items }) {
  const { t } = useTranslation('member')
  return (
    <section aria-label={title}>
      {title && <h2 className={styles.sectionTitle}>{title}</h2>}
      <ul className={styles.grid}>
        {items.map(({ key, to, icon: Icon, tone, label, body, soon, badge }) => {
          const inner = (
            <>
              <span className={clsx(styles.icon, styles[`tint_${soon ? 'grey' : tone}`])} aria-hidden="true">
                <Icon size={22} strokeWidth={2} />
              </span>
              <span className={styles.text}>
                <span className={styles.label}>
                  {label}
                  {soon && <span className={styles.soon}>{t('nav.soonLong')}</span>}
                  {badge && <span className={styles.badgePill}>{badge}</span>}
                </span>
                <span className={styles.body}>{body}</span>
              </span>
              {!soon && <ChevronRight size={18} strokeWidth={2} className={styles.chev} aria-hidden="true" />}
            </>
          )
          return (
            <li key={key}>
              {soon ? (
                <div className={clsx(styles.feature, styles.featureSoon)}>{inner}</div>
              ) : (
                <Link to={to} className={styles.feature}>
                  {inner}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** A white card for a section's summary. */
export function HubCard({ title, action, children, className }) {
  return (
    <section className={clsx(styles.card, className)}>
      {(title || action) && (
        <div className={styles.cardHead}>
          {title && <h2 className={styles.cardTitle}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, note }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd>
        {value}
        {note && <span className={styles.statNote}>{note}</span>}
      </dd>
    </div>
  )
}
