import { motion } from 'framer-motion'
import { useIntl } from 'react-intl'
import HomeHeading from '../components/HomeHeading'
import SummaryCard from '../components/SummaryCard'
import type { DashboardProps, Reward } from '../type'

export default function Dashboard({
  coins,
  userName,
  userId,
  rewards,
  pendingClaims,
  availableChores,
  rewardsRedeemed,
  onNavigate,
}: DashboardProps) {
  const intl = useIntl()
  const goal = findGoal(rewards, coins, userId)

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
      </motion.div>

      {goal ? (
        <motion.button
          type="button"
          className="w-full cursor-pointer rounded-2xl border-none bg-white p-4 text-left font-sans text-ink shadow-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          onClick={() => onNavigate('shop')}
        >
          <span className="block text-[13px] text-muted">{intl.formatMessage({ id: 'dashboard.goal.title', defaultMessage: 'Next reward' })}</span>
          <span className="block text-lg font-extrabold wrap-anywhere">{goal.name}</span>
          <span className="my-2 block h-4 overflow-hidden rounded-full bg-neutral-soft" aria-hidden="true">
            <motion.span
              className="block h-full rounded-full bg-linear-to-r from-brand to-brand-warm"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min((coins / Math.max(goal.pointsCost, 1)) * 100, 100)}%` }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
            />
          </span>
          <span className="block text-sm font-bold">
            {coins >= goal.pointsCost
              ? intl.formatMessage({ id: 'dashboard.goal.reached', defaultMessage: 'You have enough points 🎉' })
              : intl.formatMessage(
                { id: 'dashboard.goal.missing', defaultMessage: '{points, plural, one {# more point} other {# more points}} to go' },
                { points: goal.pointsCost - coins },
              )}
          </span>
        </motion.button>
      ) : null}

      {availableChores > 0 ? (
        <motion.button
          type="button"
          className="mt-5 w-full animate-pulse-soft cursor-pointer rounded-2xl border-none bg-brand px-5 py-4 font-sans text-[15px] font-bold text-white"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5 }}
          onClick={() => onNavigate('tasks')}
        >
          {intl.formatMessage({ id: 'dashboard.banner.teen', defaultMessage: '🎁 Available missions: {count}' }, { count: availableChores })}
        </motion.button>
      ) : (
        <p className="mt-5 rounded-2xl bg-success-soft px-5 py-4 font-bold text-success">
          {intl.formatMessage({ id: 'dashboard.banner.none', defaultMessage: '✅ No mission to do right now' })}
        </p>
      )}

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

/** The cheapest reward still out of reach, or else the most expensive one within reach. */
function findGoal(rewards: Reward[], coins: number, userId: number): Reward | undefined {
  const byCost = rewards
    .filter((reward) => !reward.limitReachedBy.includes(userId))
    .sort((left, right) => left.pointsCost - right.pointsCost)

  return byCost.find((reward) => reward.pointsCost > coins) ?? byCost.at(-1)
}
