import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  BookOpen,
  ChartLine,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  HeartPulse,
  PiggyBank,
  ShoppingBasket,
  Stethoscope,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import clsx from 'clsx'
import Button from '@/components/ui/Button'
import Reveal from '@/components/ui/Reveal'
import SectionHeader from '@/components/ui/SectionHeader'
import styles from './HowItWorks.module.css'

/** The loop, in the owner's order. `to` is where each step's button goes in the app. */
const STEPS = [
  { key: 'discover', tone: 'sky', icon: BookOpen, to: '/learn' },
  { key: 'assess', tone: 'leaf', icon: ClipboardPlus, to: '/health-check' },
  { key: 'connect', tone: 'ember', icon: Stethoscope, to: '/care' },
  { key: 'plan', tone: 'leaf', icon: UtensilsCrossed, to: '/plan' },
  { key: 'shop', tone: 'ember', icon: ShoppingBasket, to: '/shop' },
  { key: 'track', tone: 'sun', icon: HeartPulse, to: '/check-in' },
  { key: 'engage', tone: 'sky', icon: Users, to: '/community' },
  { key: 'save', tone: 'plum', icon: PiggyBank, to: '/wallet', soon: true },
  { key: 'improve', tone: 'leaf', icon: ChartLine, to: '/progress' },
]

/** "One loop": a clickable stepper. Each step shows a preview of that part of the app. */
export default function HowItWorks() {
  const { t } = useTranslation()
  const [active, setActive] = useState(0)
  const tabs = useRef([])
  const step = STEPS[active]
  const k = (x) => t(`landing.loop.steps.${step.key}.${x}`)
  const items = t(`landing.loop.steps.${step.key}.items`, { returnObjects: true })
  const Icon = step.icon

  const go = (i, focus = false) => {
    const next = (i + STEPS.length) % STEPS.length
    setActive(next)
    if (focus) tabs.current[next]?.focus()
    tabs.current[next]?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }
  const onKey = (e) => {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (move) (e.preventDefault(), go(active + move, true))
    if (e.key === 'Home') (e.preventDefault(), go(0, true))
    if (e.key === 'End') (e.preventDefault(), go(STEPS.length - 1, true))
  }

  return (
    <section className={styles.band} aria-labelledby="loop-title">
      <Reveal className={styles.head}>
        <SectionHeader id="loop-title" inverse title={t('landing.loop.title')} />
        <p className={styles.lead}>{t('landing.loop.intro')}</p>
      </Reveal>

      <div className={styles.stepper}>
        <p className={styles.hint}>{t('landing.loop.hint')}</p>
        <div className={styles.rail} role="tablist" aria-label={t('landing.loop.stepsLabel')} onKeyDown={onKey}>
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              ref={(el) => (tabs.current[i] = el)}
              type="button"
              role="tab"
              id={`loop-tab-${s.key}`}
              aria-selected={i === active}
              aria-controls="loop-panel"
              tabIndex={i === active ? 0 : -1}
              className={clsx(styles.tab, styles[s.tone], i === active && styles.tabOn, i < active && styles.tabDone)}
              onClick={() => go(i)}
            >
              <span className={styles.dot}>{i + 1}</span>
              <span className={styles.tabTitle}>{t(`landing.loop.steps.${s.key}.title`)}</span>
            </button>
          ))}
        </div>

        <div id="loop-panel" role="tabpanel" aria-labelledby={`loop-tab-${step.key}`} className={clsx(styles.panel, styles[step.tone])}>
          <div className={styles.copy} key={step.key}>
            <span className={styles.count}>{t('landing.loop.stepOf', { n: active + 1, total: STEPS.length })}</span>
            <h3 className={styles.stepTitle}>{k('title')}</h3>
            <p className={styles.stepBody}>{k('body')}</p>
            <div className={styles.nav}>
              <button type="button" className={styles.arrow} onClick={() => go(active - 1)} aria-label={t('landing.loop.prev')}>
                <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
              </button>
              <button type="button" className={styles.arrow} onClick={() => go(active + 1)} aria-label={t('landing.loop.next')}>
                <ChevronRight size={20} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </div>

          <figure className={styles.phone} aria-label={t('landing.loop.previewLabel', { step: k('title') })} key={`p-${step.key}`}>
            <div className={styles.screen}>
              <div className={styles.screenTop}>
                <span className={styles.screenIcon} aria-hidden="true">
                  <Icon size={22} strokeWidth={2} />
                </span>
                <span className={styles.screenApp}>Living Dose · {k('title')}</span>
                {step.soon && <span className={styles.soon}>{t('landing.loop.soon')}</span>}
              </div>
              <p className={styles.screenHeadline}>{k('headline')}</p>
              <p className={styles.screenSub}>{k('sub')}</p>
              <ul className={styles.screenItems}>
                {Array.isArray(items) &&
                  items.map((item) => (
                    <li key={item}>
                      <span className={styles.itemDot} aria-hidden="true" />
                      {item}
                    </li>
                  ))}
              </ul>
              <Button to={step.to} variant="action" size="sm" className={styles.screenCta}>
                {k('cta')}
                <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
              </Button>
            </div>
          </figure>
        </div>
      </div>
    </section>
  )
}
