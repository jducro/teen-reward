import { useIntl } from 'react-intl';
import Button from '../components/Button';
import HomeHeading from '../components/HomeHeading';
import ItemCard from '../components/ItemCard';
import Panel from '../components/Panel';
import SummaryCard from '../components/SummaryCard';
import WifiSessions from '../components/WifiSessions';
import type { ParentDashboardProps } from '../type';

export default function ParentDashboard({
  userName,
  teens,
  wifiSessions,
  pendingActionCount,
  availableChores,
  rewardsRedeemed,
  onNavigate,
}: ParentDashboardProps) {
  const intl = useIntl();

  return (
    <div className="grow pt-7.5 text-center min-[900px]:pt-2">
      <HomeHeading greeting={intl.formatMessage({ id: 'dashboard.parent.greeting', defaultMessage: 'Hello 👋' })} name={userName} />

      {pendingActionCount > 0 ? (
        <button
          type="button"
          className="mt-5 w-full animate-pulse-soft cursor-pointer rounded-2xl border-none bg-brand px-5 py-4 font-sans text-[15px] font-bold text-white"
          onClick={() => onNavigate('approvals')}
        >
          {intl.formatMessage(
            { id: 'dashboard.parent.toReview', defaultMessage: '🧾 {count, plural, one {# item} other {# items}} to review' },
            { count: pendingActionCount },
          )}
        </button>
      ) : (
        <p className="mt-5 rounded-2xl bg-success-soft px-5 py-4 font-bold text-success">
          {intl.formatMessage({ id: 'dashboard.parent.upToDate', defaultMessage: '✅ Nothing to review' })}
        </p>
      )}

      <div className="mt-4.5 grid grid-cols-3 gap-3">
        <SummaryCard icon="🧹" label={intl.formatMessage({ id: 'summary.chores', defaultMessage: 'Missions' })} value={availableChores} tone="teal" onClick={() => onNavigate('tasks')} />
        <SummaryCard icon="🧑‍🎓" label={intl.formatMessage({ id: 'nav.teens', defaultMessage: 'Teens' })} value={teens.length} tone="violet" onClick={() => onNavigate('teens')} />
        <SummaryCard icon="🎁" label={intl.formatMessage({ id: 'summary.rewardsRedeemed', defaultMessage: 'Rewards redeemed' })} value={rewardsRedeemed} tone="amber" onClick={() => onNavigate('activity')} />
      </div>

      <div className="mt-4.5 grid gap-4.5 text-left">
        <Panel title={intl.formatMessage({ id: 'dashboard.parent.teens', defaultMessage: 'Teen points' })}>
          {teens.length === 0 ? (
            <>
              <p className="text-sm text-muted">{intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}</p>
              <Button className="justify-self-start" onClick={() => onNavigate('teens')}>
                {intl.formatMessage({ id: 'teens.form.addTeen', defaultMessage: 'Add teen' })}
              </Button>
            </>
          ) : (
            teens.map((teen) => (
              <ItemCard
                key={teen.id}
                title={teen.name}
                meta={teen.ban ? (
                  <>
                    🚫 {intl.formatMessage(teen.ban.active
                      ? { id: 'teens.ban.active', defaultMessage: 'Ban in effect' }
                      : { id: 'teens.ban.scheduled', defaultMessage: 'Ban scheduled' })}
                  </>
                ) : null}
              >
                <strong>{intl.formatMessage({ id: 'common.points', defaultMessage: '{points, plural, one {# point} other {# points}}' }, { points: teen.pointsBalance })}</strong>
              </ItemCard>
            ))
          )}
        </Panel>

        <WifiSessions sessions={wifiSessions} />
      </div>
    </div>
  );
}
