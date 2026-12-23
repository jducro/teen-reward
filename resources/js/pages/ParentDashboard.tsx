import { motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import SummaryCard from '../components/SummaryCard';
import type { ParentDashboardProps } from '../type';

export default function ParentDashboard({
  userName,
  teens,
  pendingActionCount,
  availableChores,
  rewardsRedeemed,
  onNavigate,
}: ParentDashboardProps) {
  const intl = useIntl();

  return (
    <div className="dashboard">
      <motion.p className="greeting" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
        {intl.formatMessage({ id: 'dashboard.parent.greeting', defaultMessage: 'Hello 👋' })}
      </motion.p>
      <motion.h1 className="username" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
        {userName}
      </motion.h1>

      {pendingActionCount > 0 ? (
        <button type="button" className="bonus-banner bonus-banner-action" onClick={() => onNavigate('approvals')}>
          {intl.formatMessage(
            { id: 'dashboard.parent.toReview', defaultMessage: '🧾 {count, plural, one {# item} other {# items}} to review' },
            { count: pendingActionCount },
          )}
        </button>
      ) : (
        <p className="dashboard-up-to-date">
          {intl.formatMessage({ id: 'dashboard.parent.upToDate', defaultMessage: '✅ Nothing to review' })}
        </p>
      )}

      <div className="dashboard-summary-grid">
        <SummaryCard icon="🧹" label={intl.formatMessage({ id: 'summary.chores', defaultMessage: 'Missions' })} value={availableChores} tone="teal" onClick={() => onNavigate('tasks')} />
        <SummaryCard icon="🧑‍🎓" label={intl.formatMessage({ id: 'nav.teens', defaultMessage: 'Teens' })} value={teens.length} tone="violet" onClick={() => onNavigate('teens')} />
        <SummaryCard icon="🎁" label={intl.formatMessage({ id: 'summary.rewardsRedeemed', defaultMessage: 'Rewards redeemed' })} value={rewardsRedeemed} tone="amber" onClick={() => onNavigate('activity')} />
      </div>

      <section className="approval-panel">
        <h2 className="approval-panel-title">
          {intl.formatMessage({ id: 'dashboard.parent.teens', defaultMessage: 'Teen points' })}
        </h2>
        {teens.length === 0 ? (
          <>
            <p className="approval-empty">{intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}</p>
            <button type="button" className="crud-submit-btn dashboard-add-teen" onClick={() => onNavigate('teens')}>
              {intl.formatMessage({ id: 'teens.form.addTeen', defaultMessage: 'Add teen' })}
            </button>
          </>
        ) : (
          <div className="approval-list">
            {teens.map((teen) => (
              <div key={teen.id} className="approval-card">
                <div>
                  <div className="approval-title">{teen.name}</div>
                  {teen.ban ? (
                    <div className="approval-meta">
                      🚫 {intl.formatMessage(teen.ban.active
                        ? { id: 'teens.ban.active', defaultMessage: 'Ban in effect' }
                        : { id: 'teens.ban.scheduled', defaultMessage: 'Ban scheduled' })}
                    </div>
                  ) : null}
                </div>
                <strong>{intl.formatMessage({ id: 'teens.card.points', defaultMessage: '{points} points' }, { points: teen.pointsBalance })}</strong>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
