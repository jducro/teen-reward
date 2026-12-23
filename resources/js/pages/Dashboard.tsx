import { motion } from 'framer-motion'
import { useIntl } from 'react-intl'
import HomeHeading from '../components/HomeHeading'
import SummaryCard from '../components/SummaryCard'
import type { DashboardProps } from '../type'

export default function Dashboard({
  coins,
  level,
  userName,
  pendingClaims,
  availableChores,
  rewardsRedeemed,
}: DashboardProps) {
  const intl = useIntl()

  const levelNameIds = [
    'dashboard.level.1',
    'dashboard.level.2',
    'dashboard.level.3',
    'dashboard.level.4',
    'dashboard.level.5',
    'dashboard.level.6',
  ] as const

  const levelNameDefaults = [
    'Broom Novice',
    'Vacuum Apprentice',
    'Ninja Apprentice 🏆',
    'Master of Magnificent',
    'Cleanliness Champion',
    'Trash Legend',
  ]

  const previousLevelAt = thresholdForLevel(level - 1)
  const nextLevelAt = thresholdForLevel(level)
  const pct = level >= 6
    ? 100
    : Math.min(((coins - previousLevelAt) / Math.max(nextLevelAt - previousLevelAt, 1)) * 100, 100)
  const nameId = levelNameIds[level - 1]
  const nameDefault = levelNameDefaults[level - 1] ?? 'Novice'
  const name = nameId
    ? intl.formatMessage({ id: nameId, defaultMessage: nameDefault })
    : intl.formatMessage({ id: 'dashboard.level.default', defaultMessage: 'Novice' })
  const remaining = Math.max(nextLevelAt - coins, 0)

  return (
    <div className="grow pt-7.5 text-center min-[900px]:pt-2">
      <HomeHeading greeting={intl.formatMessage({ id: 'dashboard.greeting', defaultMessage: 'Hey little ninja 👋' })} name={userName} />

      <motion.div
        className="relative my-5 overflow-hidden rounded-3xl bg-linear-135 from-sun to-brand-warm p-7.5 shadow-panel"
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <span className="absolute -top-2.5 -right-2.5 text-[80px] opacity-20" aria-hidden="true">💰</span>
        <p className="mb-2 text-sm tracking-[2px] text-white uppercase">{intl.formatMessage({ id: 'dashboard.currentPoints', defaultMessage: 'Current points' })}</p>
        <motion.div
          className="text-[56px] font-black text-white text-shadow-[2px_2px_0_rgb(0_0_0/0.2)]"
          key={coins}
          initial={{ scale: 1.4 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 300 }}
        >
          {coins}
        </motion.div>
        <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 font-bold text-brand shadow-panel">
          ⭐ {name}
        </span>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
      >
        {level < 6 ? (
          <p className="mb-1.5 text-[13px] text-muted">
            {intl.formatMessage({ id: 'dashboard.nextLevelIn', defaultMessage: 'Next level in {remaining} coins' }, { remaining })}
          </p>
        ) : null}
        <div className="my-5 h-4 overflow-hidden rounded-full bg-neutral-soft">
          <motion.div
            className="h-full rounded-full bg-linear-to-r from-brand to-brand-warm"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          />
        </div>
        <p className="mt-1.5 text-[13px] text-muted">
          {level < 6
            ? intl.formatMessage({ id: 'dashboard.progressPercent', defaultMessage: '{pct}% toward level {next}' }, { pct: Math.round(pct), next: level + 1 })
            : intl.formatMessage({ id: 'dashboard.maxLevel', defaultMessage: 'Maximum level reached 🎉' })}
        </p>
      </motion.div>

      <motion.div
        className="mt-5 animate-pulse-soft rounded-2xl bg-brand px-5 py-4 text-[15px] font-bold text-white"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5 }}
      >
        {intl.formatMessage({ id: 'dashboard.banner.teen', defaultMessage: '🎁 Available missions: {count}' }, { count: availableChores })}
      </motion.div>

      <motion.div
        className="mt-4.5 grid grid-cols-3 gap-3"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.65 }}
      >
        <SummaryCard icon="🧹" label={intl.formatMessage({ id: 'summary.availableChores', defaultMessage: 'Available chores' })} value={availableChores} tone="teal" />
        <SummaryCard icon="📝" label={intl.formatMessage({ id: 'summary.pendingApprovals', defaultMessage: 'Pending approvals' })} value={pendingClaims} tone="violet" />
        <SummaryCard icon="🎁" label={intl.formatMessage({ id: 'summary.rewardsRedeemed', defaultMessage: 'Rewards redeemed' })} value={rewardsRedeemed} tone="amber" />
      </motion.div>
    </div>
  )
}

function thresholdForLevel(level: number) {
  if (level <= 0) {
    return 0
  }

  if (level === 1) {
    return 100
  }

  if (level === 2) {
    return 250
  }

  if (level === 3) {
    return 500
  }

  if (level === 4) {
    return 900
  }

  if (level === 5) {
    return 1400
  }

  return 2000
}
