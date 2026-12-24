import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AppWindow,
  ArrowRight,
  BatteryLow,
  ChevronDown,
  FlaskConical,
  Globe2,
  HandCoins,
  Handshake,
  HeartPulse,
  House,
  MapPinned,
  Sprout,
  Wallet,
  Wheat,
  Wifi,
} from 'lucide-react'
import clsx from 'clsx'
import PageIntro from '@/components/page/PageIntro'
import Pillars from '@/components/landing/Pillars'
import Button from '@/components/ui/Button'
import Reveal from '@/components/ui/Reveal'
import SectionHeader from '@/components/ui/SectionHeader'
import useDocumentTitle from '@/hooks/useDocumentTitle'
import styles from './About.module.css'

// "The 6 gaps we're closing" (drafted from the project brief, for the owner to confirm)
const GAPS = [
  { key: 'scattered', icon: AppWindow, tone: 'sky' },
  { key: 'foreign', icon: Globe2, tone: 'leaf' },
  { key: 'distance', icon: MapPinned, tone: 'ember' },
  { key: 'household', icon: House, tone: 'plum' },
  { key: 'burnout', icon: BatteryLow, tone: 'sky' },
  { key: 'cost', icon: Wallet, tone: 'ember' },
]

// "Our core philosophy", in the owner's words
const PHILOSOPHY = [
  { key: 'prevention', icon: HeartPulse, tone: 'leaf' },
  { key: 'food', icon: Wheat, tone: 'ember' },
  { key: 'affordable', icon: HandCoins, tone: 'sky' },
  { key: 'local', icon: Sprout, tone: 'leaf' },
  { key: 'tech', icon: Wifi, tone: 'sky' },
  { key: 'community', icon: Handshake, tone: 'plum' },
  { key: 'evidence', icon: FlaskConical, tone: 'ember' },
]

const TABS = { gaps: GAPS, philosophy: PHILOSOPHY }

export default function About() {
  const { t } = useTranslation()
  useDocumentTitle(t('about.docTitle'))
  const story = t('about.story', { returnObjects: true })
  const [tab, setTab] = useState('gaps')
  const [open, setOpen] = useState(null)
  const pick = (k) => {
    setTab(k)
    setOpen(null)
  }
  const onKey = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const next = tab === 'gaps' ? 'philosophy' : 'gaps'
      pick(next)
      document.getElementById(`beliefs-tab-${next}`)?.focus()
    }
  }

  return (
    <div className={styles.page}>
      <PageIntro eyebrow={t('about.eyebrow')} title={t('about.title')} intro={t('about.intro')} />

      <section className={styles.story} aria-labelledby="story-title">
        <Reveal>
          <SectionHeader id="story-title" title={t('about.storyTitle')} />
        </Reveal>
        <Reveal delay={100} className={styles.storyText}>
          {story.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </Reveal>
      </section>

      <div className={styles.purpose}>
        <Reveal className={`${styles.purposeCard} ${styles.mission}`}>
          <h2 className={styles.purposeTitle}>{t('about.missionTitle')}</h2>
          <p>{t('about.mission')}</p>
        </Reveal>
        <Reveal delay={100} className={`${styles.purposeCard} ${styles.vision}`}>
          <h2 className={styles.purposeTitle}>{t('about.visionTitle')}</h2>
          <p>{t('about.vision')}</p>
        </Reveal>
      </div>

      <section className={styles.values} aria-labelledby="beliefs-title">
        <Reveal>
          <SectionHeader id="beliefs-title" title={t('about.beliefsTitle')} />
        </Reveal>
        <div className={styles.tabs} role="tablist" aria-label={t('about.beliefsTitle')} onKeyDown={onKey}>
          {Object.keys(TABS).map((k) => (
            <button
              key={k}
              id={`beliefs-tab-${k}`}
              type="button"
              role="tab"
              aria-selected={tab === k}
              aria-controls="beliefs-panel"
              tabIndex={tab === k ? 0 : -1}
              className={clsx(styles.tab, tab === k && styles.tabOn)}
              onClick={() => pick(k)}
            >
              {t(`about.tabs.${k}`)}
              <span className={styles.tabCount}>{TABS[k].length}</span>
            </button>
          ))}
        </div>
        <div id="beliefs-panel" role="tabpanel" aria-labelledby={`beliefs-tab-${tab}`} className={styles.beliefPanel}>
          <p className={styles.beliefHint}>{t('about.beliefsIntro')}</p>
          <ul className={styles.valueGrid} key={tab}>
            {TABS[tab].map(({ key, icon: Icon, tone }, i) => {
              const isOpen = open === key
              return (
                <li key={key} className={clsx(styles.value, isOpen && styles.valueOpen)}>
                  <button
                    type="button"
                    className={styles.valueHead}
                    aria-expanded={isOpen}
                    aria-controls={`belief-${key}`}
                    onClick={() => setOpen(isOpen ? null : key)}
                  >
                    <span className={`${styles.valueIcon} ${styles[tone]}`} aria-hidden="true">
                      <Icon size={22} strokeWidth={1.8} />
                    </span>
                    <span className={styles.valueTitle}>
                      {tab === 'gaps' && <span className={styles.valueNum}>{i + 1}</span>}
                      {t(`about.${tab}.${key}.title`)}
                    </span>
                    <ChevronDown className={styles.chevron} size={20} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <div id={`belief-${key}`} className={styles.valueBodyWrap} hidden={!isOpen}>
                    <p className={styles.valueBody}>{t(`about.${tab}.${key}.body`)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      <Pillars />

      <Reveal as="section" className={styles.cta} aria-labelledby="about-cta-title">
        <div>
          <h2 id="about-cta-title" className={styles.ctaTitle}>
            {t('about.ctaTitle')}
          </h2>
          <p className={styles.ctaBody}>{t('about.ctaBody')}</p>
        </div>
        <div className={styles.ctaActions}>
          <Button to="/join" variant="action">
            {t('about.ctaPrimary')}
            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
          </Button>
          <Button to="/contact" variant="outline" className={styles.onDark}>
            {t('about.ctaSecondary')}
          </Button>
        </div>
      </Reveal>
    </div>
  )
}
