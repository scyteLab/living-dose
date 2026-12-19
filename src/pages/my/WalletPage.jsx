import { useTranslation } from 'react-i18next'
import { Gift, HandHeart, PiggyBank, ShieldCheck, ShieldPlus, Users, Wallet } from 'lucide-react'
import { FeatureGrid, HubHeader } from '@/components/member/Hub'
import styles from '@/components/member/Hub.module.css'
import Button from '@/components/ui/Button'
import useDocumentTitle from '@/hooks/useDocumentTitle'

const PLANNED = [
  { key: 'personal', icon: Wallet },
  { key: 'family', icon: Users },
  { key: 'savings', icon: PiggyBank },
  { key: 'sponsored', icon: Gift },
  { key: 'insurance', icon: ShieldPlus },
  { key: 'donate', icon: HandHeart },
]

/** My Wallet: coming soon. Shown now so members can see the full Living Dose plan. */
export default function WalletPage() {
  const { t } = useTranslation('member')
  useDocumentTitle(t('nav.wallet'))

  return (
    <div className={styles.page}>
      <HubHeader icon={Wallet} tone="ember" title={t('nav.wallet')} intro={t('wallet.intro')} />

      <FeatureGrid
        title={t('wallet.plannedTitle')}
        items={PLANNED.map(({ key, icon }) => ({ key, icon, label: t(`wallet.items.${key}.title`), body: t(`wallet.items.${key}.body`), soon: true }))}
      />

      <p className={styles.notice}>
        <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" />
        {t('wallet.partners')}
      </p>

      <div className={styles.buttons}>
        <Button to="/shop">{t('wallet.shop')}</Button>
        <Button to="/care" variant="outline">
          {t('wallet.care')}
        </Button>
      </div>
    </div>
  )
}
