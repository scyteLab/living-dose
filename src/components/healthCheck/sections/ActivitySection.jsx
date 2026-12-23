import { useTranslation } from 'react-i18next'
import Tag from '@/components/ui/Tag'
import useHealthCheck from '@/hooks/useHealthCheck'
import { ACTIVITY_LEVELS, levelForMinutes } from '@/lib/healthCheck/sections'
import { ChoiceGroup, Counter, RangeField } from '../Controls'
import styles from './Sections.module.css'

export default function ActivitySection() {
  const { t } = useTranslation('healthCheck')
  const { answers, update } = useHealthCheck()
  const { minutes, strengthDays, sleepHours = 7 } = answers.activity
  const level = answers.activity.level ?? levelForMinutes(minutes)

  const save = (patch) => update('activity', patch)

  const shown = minutes ?? 0
  const gap = 150 - shown
  const minutesBand = shown >= 150 ? ['meets', 'leaf'] : shown >= 75 ? ['getting', 'sky'] : ['grow', 'ember']
  const sleepBand = sleepHours < 7 ? ['short', 'ember'] : sleepHours <= 9 ? ['healthy', 'leaf'] : ['long', 'sky']
  const hours = sleepHours % 1 ? sleepHours.toFixed(1) : String(sleepHours)

  return (
    <>
      <ChoiceGroup
        legend={t('activity.level')}
        help={t('activity.levelHelp')}
        columns={1}
        value={level}
        onChange={(id) => save({ level: id, minutes: ACTIVITY_LEVELS.find((l) => l.id === id).minutes })}
        options={ACTIVITY_LEVELS.map(({ id }) => ({
          value: id,
          label: (
            <span className={styles.levelLabel}>
              <strong>{t(`activity.levels.${id}.title`)}</strong>
              <small>{t(`activity.levels.${id}.examples`)}</small>
            </span>
          ),
        }))}
      />
      {minutes != null && <Tag tone={minutesBand[1]}>{t(`activity.bands.${minutesBand[0]}`, { gap })}</Tag>}

      <details className={styles.exact}>
        <summary>{t('activity.exactToggle')}</summary>
        <RangeField
          label={t('activity.minutes')}
          help={t('activity.minutesHelp')}
          value={shown}
          min={0}
          max={420}
          step={10}
          onChange={(v) => save({ minutes: v, level: levelForMinutes(v) })}
          display={`${shown} ${t('activity.minutesUnit')}`}
          valueText={t('activity.minutesValue', { count: shown })}
          markerPct={(150 / 420) * 100}
          markerLabel={t('activity.target')}
          minLabel="0"
          maxLabel={t('activity.max')}
        />
      </details>

      <ChoiceGroup
        legend={t('activity.strength')}
        help={t('activity.strengthHelp')}
        value={strengthDays}
        onChange={(v) => save({ strengthDays: v })}
        options={t('activity.strengthOptions', { returnObjects: true }).map((label, value) => ({ value, label }))}
      />
      <Counter
        label={t('activity.sleep')}
        value={hours}
        unit={t('activity.hoursUnit')}
        onDecrease={() => save({ sleepHours: Math.max(3, sleepHours - 0.5) })}
        onIncrease={() => save({ sleepHours: Math.min(12, sleepHours + 0.5) })}
        decreaseLabel={t('activity.less')}
        increaseLabel={t('activity.more')}
        status={<Tag tone={sleepBand[1]}>{t(`activity.sleepBands.${sleepBand[0]}`)}</Tag>}
      />
    </>
  )
}
